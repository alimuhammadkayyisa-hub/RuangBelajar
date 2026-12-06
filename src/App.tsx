import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FASILKOM_COURSES,
  JURUSAN_MAP,
  type JurusanCode,
} from './data/courses';
import {
  formatStudentNameFromEmail,
  isRegisteredFasilkomEmail,
} from './data/allowedEmails';
import {
  ALL_CURRICULUM_2024_COURSES,
  SI_LABORATORIES,
  IK_LABORATORIES,
  PROGRAM_CURRICULUM_SUMMARIES,
} from './data/curriculum2024';
import {
  filterFasilkomCourses,
  calculateCampusSpotStatus,
  getCapacityStatus,
  detectSpacedReviewCandidates,
  formatPomodoroTime,
  calculatePollPercentages,
  calculateCourseHoursBreakdown,
  generateGoogleCalendarUrl,
  resolveSpotCoordinates,
  buildOfflineSessionMapsUrl,
  sanitizeOnlineMeetingUrl,
  type StudySessionRecord,
  type StudyLogRecord,
  type SessionMode,
  type SessionVibe,
  type AcademicTag,
} from './utils/studyLogic';
import {
  auth,
  exchangeUiSsoHandoffCode,
  fetchActiveServerSession,
  signInWithSecondaryGoogleOAuth,
  updateUserProfileInFirestore,
  saveStudySessionToFirestore,
  getCachedGoogleAccessToken,
  requestGoogleCalendarToken,
  createGoogleCalendarEventDirect,
} from './lib/firebase';
import { FasilkomCampusMap } from './components/FasilkomCampusMap';
import {
  OfflineLocationPicker,
  OfflineSessionMiniMap,
} from './components/OfflineLocationPicker';
import { GeminiStudyAssistant } from './components/GeminiStudyAssistant';
import { PythonBackendModal } from './components/PythonBackendModal';
import {
  OnboardingProfileModal,
  type ProfileFormValues,
} from './components/OnboardingProfileModal';
import { CurriculumExplorerPage } from './components/CurriculumExplorerPage';

type RoutePath =
  | '/login'
  | '/pilih-mode'
  | '/dashboard'
  | '/kurikulum'
  | '/buat-sesi'
  | '/join-sesi'
  | '/sesi-saya'
  | '/profil'
  | `/sesi/${string}`;

interface UserAccount {
  uid: string;
  nama: string;
  email: string;
  prodi: JurusanCode;
  angkatan: number;
  mode_terakhir: SessionMode;
  streak_hari: number;
  total_jam_belajar: number;
  helpful_count: number;
}

interface GoalItem {
  id: string;
  userId: string;
  userName: string;
  teksTarget: string;
  isDone: boolean;
}

interface FavoritePartnerItem {
  id: string;
  nama: string;
  initials: string;
  prodiLabel: string;
  matkulCocok: string;
  frekuensiBareng: number;
}

interface RoomRealtimeState {
  sessionId: string;
  timerSeconds: number;
  timerRunning: boolean;
  pomodoroPhase: 'FOKUS (25M)' | 'ISTIRAHAT (5M)';
  pairProgramming: {
    driver: string;
    navigator: string;
  };
  poll: {
    question: string;
    codeSnippet: string;
    options: string[];
    correctIndex: number;
    votesByUser: Record<string, number>;
    revealed: boolean;
  };
  feynmanQueue: Array<{
    id: string;
    userName: string;
    topik: string;
    status: 'menjelaskan' | 'menunggu' | 'selesai';
    remainingMinutes: number;
  }>;
  chatMessages: Array<{
    id: string;
    userId: string;
    userName: string;
    userInitials: string;
    pesan: string;
    waktu: string;
  }>;
}

const INITIAL_STUDY_LOGS: StudyLogRecord[] = [];

const INITIAL_FAVORITE_PARTNERS: FavoritePartnerItem[] = [];

export default function App() {
  // Normalize initial path — default to /login on fresh launch, support ?autostart=1
  const getInitialRoute = (): RoutePath => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return '/dashboard';
    }
    const p = window.location.pathname;
    if (
      p === '/login' ||
      p === '/pilih-mode' ||
      p === '/dashboard' ||
      p === '/kurikulum' ||
      p === '/buat-sesi' ||
      p === '/join-sesi' ||
      p === '/sesi-saya' ||
      p === '/profil' ||
      p.startsWith('/sesi/')
    ) {
      return p as RoutePath;
    }
    return '/login';
  };

  const [route, setRoute] = useState<RoutePath>(getInitialRoute);
  const [user, setUser] = useState<UserAccount>(() => {
    const defaultUser: UserAccount = {
      uid: 'mahasiswa-ui',
      nama: 'Mahasiswa Fasilkom',
      email: 'mahasiswa@ui.ac.id',
      prodi: 'SI',
      angkatan: 2023,
      mode_terakhir: 'offline',
      streak_hari: 0,
      total_jam_belajar: 0,
      helpful_count: 0,
    };
    try {
      const cached = window.sessionStorage.getItem('ruangbareng_session_user');
      if (cached) {
        const parsed = JSON.parse(cached) as Partial<UserAccount>;
        if (parsed.email && isRegisteredFasilkomEmail(parsed.email)) {
          return {
            ...defaultUser,
            uid: typeof parsed.uid === 'string' && parsed.uid ? parsed.uid : defaultUser.uid,
            nama: typeof parsed.nama === 'string' && parsed.nama ? parsed.nama : defaultUser.nama,
            email: parsed.email,
            prodi:
              parsed.prodi === 'SI' || parsed.prodi === 'IK' || parsed.prodi === 'AI'
                ? parsed.prodi
                : defaultUser.prodi,
            angkatan:
              typeof parsed.angkatan === 'number' && parsed.angkatan >= 2018
                ? parsed.angkatan
                : defaultUser.angkatan,
            mode_terakhir: parsed.mode_terakhir === 'online' ? 'online' : 'offline',
          };
        }
      }
    } catch {
      // Ignore storage error
    }
    return defaultUser;
  });

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        'ruangbareng_session_user',
        JSON.stringify({
          uid: user.uid,
          nama: user.nama,
          email: user.email,
          prodi: user.prodi,
          angkatan: user.angkatan,
          mode_terakhir: user.mode_terakhir,
        })
      );
    } catch {
      // Ignore storage quota or private mode error
    }
  }, [user.uid, user.nama, user.email, user.prodi, user.angkatan, user.mode_terakhir]);

  // Global App State — starts completely clean (0 dummy data)
  const [sessions, setSessions] = useState<StudySessionRecord[]>([]);
  const [joinedSessionIds, setJoinedSessionIds] = useState<string[]>([]);
  const [myCreatedSessionIds, setMyCreatedSessionIds] = useState<string[]>([]);
  const [studyLogs] = useState<StudyLogRecord[]>(INITIAL_STUDY_LOGS);
  const [favoritePartners, setFavoritePartners] = useState<FavoritePartnerItem[]>(
    INITIAL_FAVORITE_PARTNERS
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isPythonModalOpen, setIsPythonModalOpen] = useState(false);

  // Onboarding & Edit Profile Modal State (Nama, Jurusan, Angkatan)
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('onboarding') === '1';
  });
  const [isFirstTimeOnboarding, setIsFirstTimeOnboarding] = useState<boolean>(true);

  // Motion Preference State (Section 22.14: Penuh | Dikurangi | Minimal)
  const [motionMode, setMotionMode] = useState<'full' | 'reduced' | 'minimal'>('full');

  // Pomodoro Immersive Focus View State (Section 22.5)
  const [isFocusViewOpen, setIsFocusViewOpen] = useState<boolean>(false);

  // Notification Center State (Section 14.4)
  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      title: string;
      message: string;
      notificationType: string;
      relatedSessionId?: string;
      isRead: boolean;
      createdAt: string;
    }>
  >([]);
  const [isNotifOpen, setIsNotifOpen] = useState<boolean>(false);

  // Google Calendar Confirmation Modal State (Required by workspace-integration skill)
  const [calendarConfirmSession, setCalendarConfirmSession] =
    useState<StudySessionRecord | null>(null);
  const [calendarSyncing, setCalendarSyncing] = useState(false);

  // Login Screen State
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginEmailInput, setLoginEmailInput] = useState<string>('');
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);

  // Buat Sesi Form State
  const [formMode, setFormMode] = useState<SessionMode>('offline');
  const [formJurusanFilter, setFormJurusanFilter] = useState<'ALL' | JurusanCode>('ALL');
  const [formCourseSearch, setFormCourseSearch] = useState('');
  const [formSelectedCourseKode, setFormSelectedCourseKode] = useState('CSGE602040');
  const [formTanggal, setFormTanggal] = useState('2026-04-20');
  const [formJamMulai, setFormJamMulai] = useState('14:00');
  const [formKapasitas, setFormKapasitas] = useState(5);
  const [formDurasi, setFormDurasi] = useState(90);
  const [formLokasiGedung, setFormLokasiGedung] = useState('Gedbar Lt. 2');
  const [formLokasiLat, setFormLokasiLat] = useState<number>(-6.36462);
  const [formLokasiLng, setFormLokasiLng] = useState<number>(106.82868);
  const [formLokasiMapsUrl, setFormLokasiMapsUrl] = useState<string>(
    'https://www.google.com/maps/search/?api=1&query=-6.364620,106.828680'
  );
  const [formMeetUrl, setFormMeetUrl] = useState('https://meet.google.com/fas-belajar-ui');
  const [formTagAkademik, setFormTagAkademik] = useState<AcademicTag>('Persiapan Quiz');
  const [formDeskripsi, setFormDeskripsi] = useState('');
  const [formVibes, setFormVibes] = useState<SessionVibe>('diskusi');
  const [formError, setFormError] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Join Sesi Filter State
  const [joinSearchQuery, setJoinSearchQuery] = useState('');
  const [joinModeFilter, setJoinModeFilter] = useState<'ALL' | 'offline' | 'online'>('ALL');
  const [joinJurusanFilter, setJoinJurusanFilter] = useState<'ALL' | JurusanCode>('ALL');
  const [joinLabOrClusterFilter, setJoinLabOrClusterFilter] = useState<string>('ALL');
  const [joinOnlyAvailable, setJoinOnlyAvailable] = useState(false);
  const [joinSelectedDay, setJoinSelectedDay] = useState<number | null>(null);
  const [selectedCampusSpotId, setSelectedCampusSpotId] = useState<string | null>(null);

  // Detail Sesi / Ruang Belajar State
  const [roomState, setRoomState] = useState<RoomRealtimeState | null>(null);
  const [sessionGoals, setSessionGoals] = useState<GoalItem[]>([]);
  const [newGoalInput, setNewGoalInput] = useState('');
  const [newFeynmanTopic, setNewFeynmanTopic] = useState('');
  const [chatInput, setChatInput] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  // Exchange one-time CAS handoff code (?handoff=...) or restore active server session on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const handoffCode = params.get('handoff');
    if (handoffCode) {
      params.delete('handoff');
      const cleanQuery = params.toString();
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}`
      );
      setIsLoggingIn(true);
      exchangeUiSsoHandoffCode(handoffCode)
        .then((verifiedSession) => {
          setUser((prev) => ({
            ...prev,
            uid: verifiedSession.uid,
            nama: verifiedSession.nama,
            email: verifiedSession.email || `${verifiedSession.casUsername || 'mahasiswa'}@ui.ac.id`,
            prodi: verifiedSession.prodi,
            angkatan: verifiedSession.angkatan,
          }));
          showToast(
            `Autentikasi SSO UI berhasil: ${verifiedSession.nama} (${verifiedSession.prodi} '${String(
              verifiedSession.angkatan
            ).slice(-2)})`
          );
          navigate('/pilih-mode');
        })
        .catch((err: unknown) => {
          setLoginError(
            err instanceof Error
              ? err.message
              : 'Pertukaran kode autentikasi CAS SSO UI gagal.'
          );
        })
        .finally(() => setIsLoggingIn(false));
      return;
    }

    fetchActiveServerSession().then((activeSess) => {
      if (activeSess) {
        setUser((prev) => ({
          ...prev,
          uid: activeSess.uid,
          nama: activeSess.nama,
          email: activeSess.email || `${activeSess.casUsername || 'mahasiswa'}@ui.ac.id`,
          prodi: activeSess.prodi,
          angkatan: activeSess.angkatan,
        }));
      }
    });
  }, []);

  // Listen to Firebase Google Auth state changes (only updates display metadata if already verified)
  useEffect(() => {
    const unsub = auth.onAuthStateChanged((fbUser) => {
      if (!fbUser || !fbUser.emailVerified) return;
      const resolvedEmail = (
        fbUser.email ||
        fbUser.providerData?.find((p) => p?.email)?.email ||
        ''
      )
        .trim()
        .toLowerCase();
      if (resolvedEmail && isRegisteredFasilkomEmail(resolvedEmail)) {
        const resolvedNama =
          fbUser.displayName ||
          fbUser.providerData?.find((p) => p?.displayName)?.displayName ||
          formatStudentNameFromEmail(resolvedEmail);
        setUser((prev) => ({
          ...prev,
          uid: fbUser.uid,
          email: resolvedEmail,
          nama: prev.nama === 'Mahasiswa Fasilkom' ? resolvedNama : prev.nama,
        }));
      }
    });
    return () => unsub();
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  const navigate = (nextRoute: RoutePath) => {
    window.history.pushState({}, '', nextRoute);
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPopState = () => {
      setRoute(getInitialRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load initial sessions and notifications from server
  const fetchSessions = async () => {
    try {
      const res = await fetch('/api/sessions');
      const data = await res.json();
      if (Array.isArray(data.sessions)) {
        setSessions(data.sessions);
      }
      if (Array.isArray(data.notifications)) {
        setNotifications(data.notifications);
      }
    } catch {
      // Fallback handled gracefully
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  // Connect WebSocket when entering /sesi/:id
  const activeSessionId = route.startsWith('/sesi/')
    ? route.replace('/sesi/', '')
    : null;

  useEffect(() => {
    if (!activeSessionId) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    // Initial HTTP fetch for immediate render
    fetch(`/api/sessions/${activeSessionId}/realtime`)
      .then((r) => r.json())
      .then((d) => {
        if (d.state) setRoomState(d.state);
      })
      .catch(() => {});

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/session/${activeSessionId}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'ROOM_STATE_SYNC' && msg.state) {
          setRoomState(msg.state);
        }
      } catch {
        // Ignore parse error
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [activeSessionId]);

  //Computed metrics
  const spotStatuses = useMemo(
    () => calculateCampusSpotStatus(sessions),
    [sessions]
  );

  const courseBreakdown = useMemo(
    () => calculateCourseHoursBreakdown(studyLogs),
    [studyLogs]
  );

  const spacedReviews = useMemo(
    () => detectSpacedReviewCandidates(studyLogs, '2026-04-20'),
    [studyLogs]
  );

  const filteredFormCourses = useMemo(
    () => filterFasilkomCourses(formJurusanFilter, formCourseSearch),
    [formJurusanFilter, formCourseSearch]
  );

  const activeSession: StudySessionRecord = useMemo(() => {
    if (activeSessionId) {
      const found = sessions.find((s) => s.id === activeSessionId);
      if (found) return found;
    }
    return (
      sessions[0] || {
        id: activeSessionId || 'sesi-baru',
        hostId: user.uid,
        hostNama: user.nama,
        courseKode: 'CSGE602040',
        courseNama: 'Struktur Data & Algoritma',
        jurusan: 'IK',
        mode: user.mode_terakhir,
        tanggal: '2026-04-20',
        jamMulai: '14:00',
        durasiMenit: 90,
        kapasitasMax: 6,
        pesertaCount: 1,
        deskripsi: 'Ruang kolaborasi belajar Fasilkom UI.',
        vibes: 'diskusi',
        lokasi: user.mode_terakhir === 'offline' ? 'Gedbar Lt. 2' : 'https://meet.google.com/fas-belajar-ui',
        tagAkademik: 'Review Materi',
        isDropIn: false,
        status: 'aktif',
      }
    );
  }, [activeSessionId, sessions, user.uid, user.nama, user.mode_terakhir]);

  const sendWsAction = async (payload: Record<string, unknown>) => {
    const targetId = activeSessionId || activeSession.id;
    try {
      const res = await fetch(`/api/sessions/${targetId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data?.state) {
        setRoomState(data.state);
      }
    } catch {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(payload));
      }
    }
  };

  // ============================================================================
  // EVENT HANDLERS
  // ============================================================================

  const handleStartCasSsoLogin = () => {
    setLoginError(null);
    setIsLoggingIn(true);
    window.location.assign('/auth/ui/login');
  };

  const handleGoogleOAuthPopupLogin = async () => {
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const verifiedSession = await signInWithSecondaryGoogleOAuth();
      setUser((prev) => ({
        ...prev,
        uid: verifiedSession.uid,
        email: verifiedSession.email || prev.email,
        nama: verifiedSession.nama,
        prodi: verifiedSession.prodi,
        angkatan: verifiedSession.angkatan,
      }));
      showToast(
        `Selamat datang di RuangBareng (${verifiedSession.email}). Silakan lengkapi profil akademikmu!`
      );
      setIsFirstTimeOnboarding(true);
      setIsOnboardingModalOpen(true);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun Google. Pastikan kamu menggunakan akun resmi @ui.ac.id atau masuk melalui SSO UI.';
      setLoginError(message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSaveProfileOnboarding = async (values: ProfileFormValues) => {
    try {
      const res = await fetch('/api/user/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan profil');
      }
      if (Array.isArray(data.notifications)) {
        setNotifications(data.notifications);
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('wajib')) {
        throw err;
      }
    }

    setUser((prev) => ({
      ...prev,
      nama: values.nama,
      prodi: values.prodi,
      angkatan: values.angkatan,
      mode_terakhir: values.mode_terakhir,
    }));
    setFormMode(values.mode_terakhir);

    await updateUserProfileInFirestore({
      nama: values.nama,
      prodi: values.prodi,
      angkatan: values.angkatan,
      mode_terakhir: values.mode_terakhir,
      streak_hari: user.streak_hari,
      total_jam_belajar: user.total_jam_belajar,
      helpful_count: user.helpful_count,
    });

    setIsOnboardingModalOpen(false);
    showToast(
      `Profil tersimpan: ${values.nama} (${JURUSAN_MAP[values.prodi]} '${String(
        values.angkatan
      ).slice(-2)})!`
    );
    if (route === '/login') {
      navigate('/pilih-mode');
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      const res = await fetch('/api/notifications/mark-read', { method: 'POST' });
      const data = await res.json();
      if (Array.isArray(data.notifications)) {
        setNotifications(data.notifications);
      }
    } catch {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    }
  };

  const handleSelectMode = async (mode: SessionMode) => {
    try {
      await fetch('/api/user/mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
    } catch {
      // Ignore network error
    }
    setUser((prev) => ({ ...prev, mode_terakhir: mode }));
    setFormMode(mode);
    showToast(
      `Mode belajar ${mode === 'online' ? 'Online' : 'Offline di Kampus Fasilkom'} dipilih.`
    );
    navigate('/dashboard');
  };

  const handleDropInFocusNow = async () => {
    try {
      const res = await fetch('/api/sessions/drop-in', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RuangBareng-Uid': user.uid,
        },
        body: JSON.stringify({ hostId: user.uid, hostNama: user.nama }),
      });
      const data = await res.json();
      if (data.session?.id) {
        const dropSession: StudySessionRecord = data.session;
        setSessions((prev) => {
          const exists = prev.some((s) => s.id === dropSession.id);
          if (exists) {
            return prev.map((s) => (s.id === dropSession.id ? dropSession : s));
          }
          return [dropSession, ...prev];
        });
        showToast('Masuk ke Ruang Hening Fokus Sekarang (Body Doubling)...');
        navigate(`/sesi/${dropSession.id}`);
        return;
      }
    } catch {
      // Fallback
    }
    navigate('/sesi/sesi-dropin-live');
  };

  const handleCreateSessionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (formDurasi < 30) {
      setFormError('Durasi sesi belajar minimal adalah 30 menit.');
      return;
    }
    if (formKapasitas < 2 || formKapasitas > 20) {
      setFormError('Kapasitas peserta harus antara 2 hingga 20 orang.');
      return;
    }

    const courseObj =
      FASILKOM_COURSES.find((c) => c.kode === formSelectedCourseKode) ||
      FASILKOM_COURSES[0];

    const lokasiFinal =
      formMode === 'offline'
        ? formLokasiGedung
        : sanitizeOnlineMeetingUrl(formMeetUrl);

    const resolvedOfflineCoords = resolveSpotCoordinates(lokasiFinal);
    const finalLat =
      formMode === 'offline'
        ? formLokasiLat || resolvedOfflineCoords.lat
        : undefined;
    const finalLng =
      formMode === 'offline'
        ? formLokasiLng || resolvedOfflineCoords.lng
        : undefined;
    const finalMapsUrl =
      formMode === 'offline'
        ? buildOfflineSessionMapsUrl({
            lokasi: lokasiFinal,
            lokasiLat: finalLat,
            lokasiLng: finalLng,
            lokasiMapsUrl: formLokasiMapsUrl,
          })
        : undefined;

    try {
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RuangBareng-Uid': user.uid,
        },
        body: JSON.stringify({
          hostId: user.uid,
          hostNama: user.nama,
          courseKode: courseObj.kode,
          courseNama: courseObj.nama,
          jurusan: courseObj.jurusan,
          mode: formMode,
          tanggal: formTanggal,
          jamMulai: formJamMulai,
          durasiMenit: formDurasi,
          kapasitasMax: formKapasitas,
          deskripsi:
            formDeskripsi.trim() ||
            `Belajar bareng ${courseObj.nama} (${formTagAkademik}).`,
          vibes: formVibes,
          lokasi: lokasiFinal,
          lokasiLat: finalLat,
          lokasiLng: finalLng,
          lokasiMapsUrl: finalMapsUrl,
          tagAkademik: formTagAkademik,
          isDropIn: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Gagal membuat sesi.');
        return;
      }

      const created: StudySessionRecord = data.session;
      setSessions((prev) => [created, ...prev]);
      setMyCreatedSessionIds((prev) => [created.id, ...prev]);
      await saveStudySessionToFirestore(created);
      showToast(`Sesi "${created.courseNama}" berhasil diterbitkan!`);
      navigate(`/sesi/${created.id}`);
    } catch {
      setFormError('Terjadi kesalahan saat menyimpan sesi.');
    }
  };

  const handleJoinSession = async (session: StudySessionRecord) => {
    if (joinedSessionIds.includes(session.id)) {
      navigate(`/sesi/${session.id}`);
      return;
    }
    if (session.pesertaCount >= session.kapasitasMax) {
      showToast('Maaf, kapasitas sesi ini sudah penuh.');
      return;
    }

    try {
      const res = await fetch(`/api/sessions/${session.id}/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RuangBareng-Uid': user.uid,
        },
        body: JSON.stringify({ userId: user.uid, userName: user.nama }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.notifications)) {
          setNotifications(data.notifications);
        }
        setSessions((prev) =>
          prev.map((s) =>
            s.id === session.id
              ? data?.session || { ...s, pesertaCount: s.pesertaCount + 1 }
              : s
          )
        );
        setJoinedSessionIds((prev) => [...prev, session.id]);
        showToast(`Berhasil bergabung ke sesi ${session.courseNama}!`);
        navigate(`/sesi/${session.id}`);
      }
    } catch {
      // Fallback
    }
  };

  const handleLeaveSession = async (sessionId: string) => {
    try {
      await fetch(`/api/sessions/${sessionId}/leave`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RuangBareng-Uid': user.uid,
        },
        body: JSON.stringify({ userId: user.uid, userName: user.nama }),
      });
    } catch {
      // Ignore
    }
    setJoinedSessionIds((prev) => prev.filter((id) => id !== sessionId));
    setSessions((prev) =>
      prev.map((s) =>
        s.id === sessionId && s.pesertaCount > 1
          ? { ...s, pesertaCount: s.pesertaCount - 1 }
          : s
      )
    );
    showToast('Kamu telah keluar dari sesi belajar.');
  };

  const handleCancelSession = async (sessionId: string) => {
    try {
      const res = await fetch(
        `/api/sessions/${sessionId}?userId=${encodeURIComponent(user.uid)}`,
        {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            'X-RuangBareng-Uid': user.uid,
          },
          body: JSON.stringify({ userId: user.uid }),
        }
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        showToast(errData.error || 'Hanya host sesi yang dapat membatalkan sesi ini.');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data?.notifications)) {
        setNotifications(data.notifications);
      }
    } catch {
      // Ignore
    }
    setMyCreatedSessionIds((prev) => prev.filter((id) => id !== sessionId));
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    showToast('Sesi belajar telah dibatalkan.');
  };

  const handleQuickCreateSpacedReview = async (
    courseKode: string,
    courseNama: string,
    topik: string
  ) => {
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostId: user.uid,
        hostNama: user.nama,
        courseKode,
        courseNama,
        jurusan: user.prodi,
        mode: user.mode_terakhir,
        tanggal: '2026-04-20',
        jamMulai: '19:00',
        durasiMenit: 30,
        kapasitasMax: 4,
        deskripsi: `Spaced Review 30 menit untuk menguatkan retensi topik: ${topik}.`,
        vibes: 'diskusi',
        lokasi:
          user.mode_terakhir === 'offline'
            ? 'Perpus Gedlam Lt. 2'
            : 'https://meet.google.com/fas-review-h3',
        tagAkademik: 'Review Materi',
        isDropIn: false,
      }),
    });
    const data = await res.json();
    if (data.session) {
      setSessions((prev) => [data.session, ...prev]);
      setMyCreatedSessionIds((prev) => [data.session.id, ...prev]);
      showToast(`Sesi Spaced Review 30 menit "${courseNama}" berhasil dibuat!`);
      navigate(`/sesi/${data.session.id}`);
    }
  };

  const handleToggleFavoritePartner = (partner: {
    id: string;
    nama: string;
    initials: string;
    prodiLabel: string;
  }) => {
    const exists = favoritePartners.some((p) => p.id === partner.id);
    if (exists) {
      setFavoritePartners((prev) => prev.filter((p) => p.id !== partner.id));
      showToast(`${partner.nama} dihapus dari Partner Favorit.`);
    } else {
      setFavoritePartners((prev) => [
        ...prev,
        {
          ...partner,
          matkulCocok: activeSession.courseNama,
          frekuensiBareng: 1,
        },
      ]);
      showToast(`${partner.nama} ditambahkan ke Partner Favorit!`);
    }
  };

  const handleConfirmSaveToGoogleCalendar = async () => {
    if (!calendarConfirmSession) return;
    setCalendarSyncing(true);
    try {
      const token = getCachedGoogleAccessToken() || (await requestGoogleCalendarToken());
      await createGoogleCalendarEventDirect(calendarConfirmSession, token);
      showToast('Jadwal sesi berhasil disimpan langsung ke Google Calendar kamu!');
    } catch {
      const link = document.createElement('a');
      link.href = generateGoogleCalendarUrl(calendarConfirmSession);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Membuka jadwal sesi di Google Calendar (@ui.ac.id)...');
    } finally {
      setCalendarSyncing(false);
      setCalendarConfirmSession(null);
    }
  };

  // ============================================================================
  // SHARED TOP NAVBAR (For Authenticated Pages)
  // ============================================================================
  const renderNavbar = () => (
    <header className="sticky top-0 z-40 bg-light-surface-lowest/95 backdrop-blur-md border-b border-light-outline-variant">
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="logo-brand-shell flex items-center cursor-pointer text-left shrink-0 rounded-xl bg-white px-3 py-1 border border-light-surface-high"
            aria-label="RuangBareng Beranda"
          >
            <img
              src="/assets/aistudio/RuangBareng_Education_Logo_0d6c84da.png"
              alt="RuangBareng Belajar Bersama Lebih Bermakna"
              className="logo-brand-img h-10 sm:h-11 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
          </button>

          <nav className="hidden md:flex items-center gap-1">
            {(
              [
                { path: '/dashboard', label: 'Dashboard' },
                { path: '/kurikulum', label: 'Kurikulum' },
                { path: '/buat-sesi', label: 'Buat Sesi' },
                { path: '/join-sesi', label: 'Cari Sesi' },
                { path: '/sesi-saya', label: 'Sesi Saya' },
                { path: '/profil', label: 'Profil' },
              ] as const
            ).map((navItem) => {
              const isActive = route === navItem.path;
              return (
                <button
                  key={navItem.path}
                  type="button"
                  onClick={() => navigate(navItem.path)}
                  className={`px-3.5 py-2 rounded-lg font-label text-sm transition-colors cursor-pointer ${
                    isActive
                      ? 'font-semibold text-light-primary bg-light-primary-container/60'
                      : 'font-medium text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-low'
                  }`}
                >
                  {navItem.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Mode Badge Switcher */}
          <button
            type="button"
            onClick={() => navigate('/pilih-mode')}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-light-surface-low hover:bg-light-surface-high border border-light-outline-variant text-xs font-label font-semibold text-light-on-surface transition-colors cursor-pointer"
            title="Klik untuk ganti mode belajar"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                user.mode_terakhir === 'offline'
                  ? 'bg-light-secondary'
                  : 'bg-light-primary'
              }`}
            ></span>
            <span>
              Mode: {user.mode_terakhir === 'offline' ? 'Offline' : 'Online'}
            </span>
          </button>

          {/* Notification Center Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsNotifOpen((prev) => !prev)}
              aria-label="Pusat Notifikasi"
              className="relative px-3 py-1.5 rounded-lg bg-light-surface-low hover:bg-light-surface-high border border-light-outline-variant text-xs font-label font-semibold text-light-on-surface transition-colors cursor-pointer"
            >
              <span>Notifikasi</span>
              {notifications.filter((n) => !n.isRead).length > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-xs bg-light-secondary text-white font-mono text-[10px] font-bold tabular-nums">
                  {notifications.filter((n) => !n.isRead).length}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-light-surface-lowest border border-light-outline-variant rounded-2xl shadow-xl p-4 z-50 animate-modal-spring">
                <div className="flex items-center justify-between pb-3 border-b border-light-surface-high">
                  <div>
                    <span className="font-headline font-bold text-sm text-light-on-surface block">
                      Pusat Notifikasi Akademik
                    </span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant">
                      Update sesi, partner &amp; review materi
                    </span>
                  </div>
                  {notifications.length > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkNotificationsRead}
                      className="text-xs font-semibold text-light-primary hover:underline cursor-pointer"
                    >
                      Tandai dibaca
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <div className="py-6 text-center">
                    <p className="font-headline font-semibold text-xs text-light-on-surface mb-1">
                      Belum Ada Notifikasi Baru
                    </p>
                    <p className="text-xs text-light-on-surface-variant">
                      Notifikasi saat teman bergabung ke sesi atau jadwal belajar terdekat akan tampil di sini.
                    </p>
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-light-surface-high mt-2">
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`py-2.5 px-2 rounded-lg transition-colors ${
                          n.isRead ? 'opacity-75' : 'bg-light-primary-container/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-headline font-bold text-xs text-light-on-surface">
                            {n.title}
                          </span>
                          <span className="font-mono text-[10px] text-light-on-surface-variant shrink-0">
                            {n.createdAt}
                          </span>
                        </div>
                        <p className="text-xs text-light-on-surface-variant mt-0.5 leading-relaxed">
                          {n.message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Edit Profile Quick Trigger */}
          <button
            type="button"
            onClick={() => {
              setIsFirstTimeOnboarding(false);
              setIsOnboardingModalOpen(true);
            }}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-surface-low hover:bg-light-surface-high border border-light-outline-variant text-xs font-label font-semibold text-light-on-surface transition-colors cursor-pointer"
          >
            Edit Profil
          </button>

          {/* User Avatar Button */}
          <button
            type="button"
            onClick={() => navigate('/profil')}
            className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg hover:bg-light-surface-low transition-colors cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-light-primary-container text-light-on-primary-container font-headline font-bold text-xs flex items-center justify-center">
              {user.nama
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)}
            </div>
            <div className="hidden sm:block text-left">
              <p className="font-label font-semibold text-xs text-light-on-surface leading-tight">
                {user.nama}
              </p>
              <p className="font-mono text-[11px] text-light-on-surface-variant leading-tight">
                {JURUSAN_MAP[user.prodi]} &apos;{String(user.angkatan).slice(-2)}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Bar */}
      <div className="md:hidden border-t border-light-surface-high bg-light-surface-lowest px-4 py-2 flex items-center gap-1.5 overflow-x-auto">
        {(
          [
            { path: '/dashboard', label: 'Dashboard' },
            { path: '/kurikulum', label: 'Kurikulum' },
            { path: '/buat-sesi', label: 'Buat Sesi' },
            { path: '/join-sesi', label: 'Cari Sesi' },
            { path: '/sesi-saya', label: 'Sesi Saya' },
            { path: '/profil', label: 'Profil' },
          ] as const
        ).map((navItem) => {
          const isActive = route === navItem.path;
          return (
            <button
              key={navItem.path}
              type="button"
              onClick={() => navigate(navItem.path)}
              className={`px-3 py-1.5 rounded-lg font-label text-xs whitespace-nowrap transition-colors cursor-pointer ${
                isActive
                  ? 'font-semibold text-light-primary bg-light-primary-container/70'
                  : 'font-medium text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              {navItem.label}
            </button>
          );
        })}
      </div>
    </header>
  );

  // ============================================================================
  // PAGE A: HALAMAN LOGIN (/login) — Section 22.1 Premium Hero & Google Sign-In
  // ============================================================================
  const renderLoginPage = () => (
    <div className="min-h-screen flex flex-col lg:flex-row bg-light-surface">
      {/* Left Brand & Interactive Academic Showcase Column (58%) */}
      <section className="lg:w-[58%] bg-light-primary text-light-on-primary p-8 sm:p-12 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(#FFFFFF 1.5px, transparent 1.5px)',
            backgroundSize: '24px 24px',
          }}
        ></div>
        <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-light-secondary opacity-20 blur-3xl pointer-events-none animate-breathe"></div>
        <div className="absolute -top-24 right-12 w-80 h-80 rounded-full bg-blue-400 opacity-15 blur-3xl pointer-events-none animate-breathe"></div>

        {/* Top Identity Bar: Animated RuangBareng Education Logo */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="logo-brand-shell inline-flex items-center bg-white px-3.5 py-1.5 rounded-2xl">
            <img
              src="/assets/aistudio/RuangBareng_Education_Logo_0d6c84da.png"
              alt="RuangBareng Belajar Bersama Lebih Bermakna"
              className="logo-brand-img h-11 sm:h-13 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 border border-white/15 font-mono text-xs text-light-primary-container tabular-nums">
            <span className="w-2 h-2 rounded-full bg-emerald-400 live-dot"></span>
            <span>{sessions.filter((s) => s.status === 'aktif').length} Sesi Live</span>
          </div>
        </div>

        {/* Center Abstracted Hero & Interactive Visual Cards (Section 22.1) */}
        <div className="relative z-10 my-10 lg:my-6 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-white/12 border border-white/15 text-white font-mono text-xs font-semibold tracking-wide mb-4 animate-entrance">
            <img
              src="/assets/aistudio/logo_a3dba2ce.png"
              alt=""
              className="w-4 h-4 object-contain"
              referrerPolicy="no-referrer"
            />
            <span>FASILKOM UI • RUANG KOLABORASI</span>
          </div>
          <h1
            className="font-display font-bold text-3xl sm:text-4xl lg:text-[44px] leading-[1.12] tracking-tight mb-3 animate-entrance delay-1"
            style={{ textWrap: 'balance' }}
          >
            Belajar Bareng, Lebih Bermakna.
          </h1>
          <p className="font-body text-base text-light-primary-container/90 leading-relaxed mb-7 max-w-xl animate-entrance delay-2">
            Ruang belajar kolaboratif mahasiswa Ilmu Komputer, Sistem Informasi, dan Kecerdasan Buatan Fasilkom UI, daring maupun tatap muka di kampus.
          </p>

          {/* Abstracted Floating Interactive Canvas (Linear / Raycast inspired visual widgets) */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 animate-entrance delay-3">
            {/* Widget 1: Collaborative Prodi Nodes + Animated SVG Connection */}
            <div className="sm:col-span-7 rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-xs flex items-center justify-between gap-3 animate-float-card">
              <div className="flex items-center gap-3">
                <div className="flex -space-x-2">
                  <div className="w-9 h-9 rounded-full bg-white text-light-primary font-display font-bold text-xs flex items-center justify-center ring-2 ring-light-primary">
                    IK
                  </div>
                  <div className="w-9 h-9 rounded-full bg-light-secondary text-white font-display font-bold text-xs flex items-center justify-center ring-2 ring-light-primary">
                    SI
                  </div>
                  <div className="w-9 h-9 rounded-full bg-emerald-600 text-white font-display font-bold text-xs flex items-center justify-center ring-2 ring-light-primary">
                    AI
                  </div>
                </div>
                <div>
                  <div className="font-headline font-bold text-sm text-white">
                    IK · SI · AI
                  </div>
                  <div className="font-mono text-[11px] text-light-primary-container">
                    Peer Study &amp; Pair Programming
                  </div>
                </div>
              </div>

              <svg
                className="w-24 h-10 shrink-0"
                viewBox="0 0 120 44"
                fill="none"
                aria-hidden="true"
              >
                <line
                  x1="16"
                  y1="24"
                  x2="60"
                  y2="12"
                  stroke="#E8EEFF"
                  strokeWidth="1.5"
                  className="animate-connection-line"
                />
                <line
                  x1="60"
                  y1="12"
                  x2="104"
                  y2="26"
                  stroke="#E8EEFF"
                  strokeWidth="1.5"
                  className="animate-connection-line"
                />
                <circle cx="16" cy="24" r="5.5" fill="#FFFFFF" />
                <circle cx="60" cy="12" r="6.5" fill="#C8001A" />
                <circle cx="104" cy="26" r="5.5" fill="#10B981" />
              </svg>
            </div>

            {/* Widget 2: Live Synced Pomodoro Ring Preview */}
            <div className="sm:col-span-5 rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-xs flex items-center justify-between gap-3 animate-float-card-delayed">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-light-primary-container block">
                  POMODORO SINKRON
                </span>
                <span className="font-mono font-bold text-xl text-white tabular-nums">
                  25:00
                </span>
                <span className="font-mono text-[11px] text-emerald-300 block">
                  ● Fokus Bersama
                </span>
              </div>
              <svg className="w-12 h-12 -rotate-90 shrink-0" viewBox="0 0 44 44">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="rgba(255,255,255,0.18)"
                  strokeWidth="4"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="#C8001A"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray="113"
                  strokeDashoffset="28"
                />
              </svg>
            </div>

            {/* Widget 3: Abstracted Campus Spots & Modes Strip */}
            <div className="sm:col-span-12 rounded-2xl bg-white/8 border border-white/15 px-4 py-3 backdrop-blur-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {['Gedbar', 'Gedbarbar', 'Gedlam', 'Perpus UI', 'Google Meet'].map(
                  (spot) => (
                    <span
                      key={spot}
                      className="px-2.5 py-1 rounded-lg bg-white/12 font-mono text-[11px] text-white font-medium"
                    >
                      {spot}
                    </span>
                  )
                )}
              </div>
              <span className="font-mono text-[11px] text-light-primary-container">
                Online &amp; Tatap Muka
              </span>
            </div>
          </div>
        </div>

        {/* Bottom Footer Note */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 pt-5 border-t border-white/15 text-xs text-light-primary-container/85">
          <div className="flex items-center gap-2">
            <img
              src="/assets/aistudio/logo_a3dba2ce.png"
              alt="Makara Fasilkom UI"
              className="w-4 h-4 object-contain"
              referrerPolicy="no-referrer"
            />
            <span>Fakultas Ilmu Komputer Universitas Indonesia</span>
          </div>
          <span className="font-mono">@ui.ac.id</span>
        </div>
      </section>

      {/* Right Login Card Column (42%) — Abstracted, Clean Google OAuth Sign-In */}
      <section className="lg:w-[42%] flex items-center justify-center p-6 sm:p-12 lg:p-16 bg-light-surface">
        <div className="w-full max-w-[420px] animate-entrance delay-1">
          <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-7 sm:p-9 shadow-sm">
            {/* Animated Logo Showcase Header with Orbital Accent */}
            <div className="mb-6 pb-5 border-b border-light-surface-high flex flex-col items-center justify-center relative">
              <div className="logo-brand-shell rounded-2xl bg-white px-4 py-2.5 border border-light-surface-high flex items-center justify-center">
                <img
                  src="/assets/aistudio/RuangBareng_Education_Logo_0d6c84da.png"
                  alt="Logo RuangBareng Belajar Bersama Lebih Bermakna"
                  className="logo-brand-img h-16 sm:h-20 w-auto object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            <div className="mb-6 text-center">
              <h2 className="font-headline font-bold text-2xl text-light-on-surface tracking-tight">
                Masuk ke RuangBareng
              </h2>
              <p className="font-body text-sm text-light-on-surface-variant mt-1.5 leading-relaxed">
                Gunakan akun resmi <span className="font-semibold text-light-primary">SSO Universitas Indonesia</span> atau <span className="font-semibold text-light-primary">Google @ui.ac.id</span> untuk mulai berkolaborasi.
              </p>
            </div>

            {loginError && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-light-secondary-container border border-light-secondary/30 text-light-on-secondary-container text-xs font-medium leading-relaxed"
              >
                {loginError}
              </div>
            )}

            {/* Official SSO UI & Google @ui.ac.id Sign-In Actions */}
            <div className="space-y-3">
              {/* Primary Official SSO Universitas Indonesia Button */}
              <button
                type="button"
                onClick={handleStartCasSsoLogin}
                disabled={isLoggingIn}
                className="w-full py-3.5 px-5 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white font-label font-semibold text-sm flex items-center justify-center gap-3 transition-all cursor-pointer btn-magnetic shadow-sm disabled:opacity-60"
              >
                <img
                  src="/assets/aistudio/logo_a3dba2ce.png"
                  alt=""
                  className="w-5 h-5 object-contain shrink-0"
                  referrerPolicy="no-referrer"
                />
                <span className="whitespace-nowrap">
                  {isLoggingIn
                    ? 'Menghubungkan ke SSO UI...'
                    : 'Masuk dengan SSO Universitas Indonesia'}
                </span>
              </button>

              {/* Secondary Google @ui.ac.id Button */}
              <button
                type="button"
                onClick={handleGoogleOAuthPopupLogin}
                disabled={isLoggingIn}
                className="w-full py-3 px-5 rounded-xl bg-light-surface hover:bg-light-surface-low border border-light-outline-variant text-light-on-surface font-label font-semibold text-xs sm:text-sm flex items-center justify-center gap-3 transition-all cursor-pointer disabled:opacity-60"
              >
                <span className="w-6 h-6 rounded-md bg-white border border-light-outline-variant/60 flex items-center justify-center shrink-0">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v2.98h3.86c2.26-2.09 3.56-5.17 3.56-8.8z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-2.98c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.31c-.25-.72-.38-1.49-.38-2.31s.14-1.59.38-2.31V6.6H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.4l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.6l3.98 3.09c.95-2.85 3.6-4.94 6.73-4.94z"
                    />
                  </svg>
                </span>
                <span className="whitespace-nowrap">
                  Masuk dengan Google (@ui.ac.id)
                </span>
              </button>
            </div>

            {/* Quick Link to Explore Official Curriculum (SI · IK · KA) */}
            <div className="mt-5 pt-4 border-t border-light-surface-high flex items-center justify-between gap-2">
              <span className="font-label text-xs text-light-on-surface-variant">
                Katalog Mata Kuliah Fasilkom UI
              </span>
              <button
                type="button"
                onClick={() => navigate('/kurikulum')}
                className="font-label font-semibold text-xs text-light-primary hover:underline cursor-pointer"
              >
                Lihat Kurikulum (SI · IK · KA)
              </button>
            </div>

            {/* Minimal Step Strip */}
            <div className="mt-4 pt-4 border-t border-light-surface-high flex items-center justify-between text-xs font-label text-light-on-surface-variant">
              <span className="inline-flex items-center gap-1.5 font-semibold text-light-primary">
                <span className="w-2 h-2 rounded-full bg-light-primary"></span>
                1. Masuk Akun UI
              </span>
              <span className="w-1 h-1 rounded-full bg-light-outline-variant"></span>
              <span>2. Profil Prodi</span>
              <span className="w-1 h-1 rounded-full bg-light-outline-variant"></span>
              <span>3. Ruang Belajar</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );

  // ============================================================================
  // PAGE B: HALAMAN PILIH MODE (/pilih-mode)
  // ============================================================================
  const renderPilihModePage = () => (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant">
        <div className="max-w-[1040px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="logo-brand-shell flex items-center rounded-xl bg-white px-3 py-1 border border-light-surface-high">
            <img
              src="/assets/aistudio/RuangBareng_Education_Logo_0d6c84da.png"
              alt="RuangBareng Belajar Bersama Lebih Bermakna"
              className="logo-brand-img h-10 sm:h-11 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-md bg-semantic-success-container text-semantic-on-success-container font-mono text-xs font-medium">
              ✓ {user.email}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[800px] animate-entrance">
          <div className="text-center max-w-lg mx-auto mb-9">
            <h1 className="font-display font-bold text-3xl sm:text-4xl text-light-on-surface tracking-tight mb-2">
              Pilih Mode Belajar
            </h1>
            <p className="font-body text-sm sm:text-base text-light-on-surface-variant">
              Halo, <span className="font-semibold text-light-on-surface">{user.nama}</span>. Sesuaikan ruang belajarmu hari ini.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Option 1: ONLINE */}
            <div
              onClick={() => handleSelectMode('online')}
              className="card-interactive bg-light-surface-lowest border-2 border-light-outline-variant hover:border-light-primary rounded-2xl p-7 flex flex-col justify-between text-left cursor-pointer group"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-11 h-11 rounded-xl bg-light-primary-container text-light-primary flex items-center justify-center font-bold text-lg">
                    💻
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-light-primary-container text-light-on-primary-container font-mono text-xs font-semibold">
                    Google Meet · Zoom · Discord
                  </span>
                </div>
                <h2 className="font-headline font-bold text-2xl text-light-on-surface mb-1.5 group-hover:text-light-primary transition-colors">
                  Mode Online
                </h2>
                <p className="font-body text-sm text-light-on-surface-variant leading-relaxed mb-5">
                  Kolaborasi daring untuk pengerjaan TP, review kuis, dan diskusi screen-sharing.
                </p>
              </div>
              <div className="pt-4 border-t border-light-surface-high flex items-center justify-between">
                <span className="font-mono text-xs text-light-on-surface-variant">
                  Ruang Virtual
                </span>
                <span className="font-label font-semibold text-sm text-light-primary">
                  Pilih Online
                </span>
              </div>
            </div>

            {/* Option 2: OFFLINE */}
            <div
              onClick={() => handleSelectMode('offline')}
              className="card-interactive bg-light-surface-lowest border-2 border-light-primary rounded-2xl p-7 flex flex-col justify-between text-left cursor-pointer group relative"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-11 h-11 rounded-xl bg-light-secondary-container text-light-secondary flex items-center justify-center font-bold text-lg">
                    🏛️
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-light-secondary-container text-light-on-secondary-container font-mono text-xs font-semibold">
                    Gedbar · Gedbarbar · Perpus
                  </span>
                </div>
                <h2 className="font-headline font-bold text-2xl text-light-on-surface mb-1.5 group-hover:text-light-secondary transition-colors">
                  Mode Offline
                </h2>
                <p className="font-body text-sm text-light-on-surface-variant leading-relaxed mb-5">
                  Tatap muka langsung di spot kampus Fasilkom UI dengan indikator kepadatan live.
                </p>
              </div>
              <div className="pt-4 border-t border-light-surface-high flex items-center justify-between">
                <span className="font-mono text-xs text-light-on-surface-variant">
                  Kampus Fasilkom UI
                </span>
                <span className="font-label font-semibold text-sm text-light-secondary">
                  Pilih Offline
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );

  // ============================================================================
  // PAGE C: HALAMAN DASHBOARD (/dashboard)
  // ============================================================================
  const renderDashboardPage = () => {
    const activeUpcoming = sessions.filter((s) => !s.isDropIn && s.status === 'aktif');
    const dropInSession =
      sessions.find((s) => s.isDropIn) || {
        pesertaCount: 0,
      };
    const nearestSession = activeUpcoming[0] || null;

    return (
      <div className="min-h-screen flex flex-col bg-light-surface">
        {renderNavbar()}

        <main className="max-w-[1280px] w-full mx-auto px-6 py-8 flex-1">
          {/* Welcome Header & Reminder Banner */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-8 animate-entrance">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-light-primary mb-1">
                PLATFORM KOLABORASI BELAJAR • FASILKOM UI
              </span>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-light-on-surface tracking-tight">
                Halo, {user.nama}! Siap belajar bareng hari ini?
              </h1>
              <p className="font-body text-sm text-light-on-surface-variant mt-1.5">
                {activeUpcoming.length === 0
                  ? 'Belum ada sesi belajar aktif saat ini. Yuk mulai buat sesi belajar pertamamu!'
                  : `Ada ${activeUpcoming.length} sesi belajar aktif untuk mata kuliah semester ini di Fasilkom UI.`}
              </p>
            </div>

            {/* Active Reminder Banner (or Clean Launch Card if no sessions yet) */}
            <div className="lg:col-span-5">
              {nearestSession ? (
                <div className="bg-light-primary text-white rounded-xl p-4 sm:p-5 flex items-center justify-between gap-4 shadow-xs border border-light-on-primary-container">
                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-lg bg-light-secondary text-white flex items-center justify-center shrink-0 mt-0.5 font-bold">
                      ⏰
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] uppercase tracking-wider bg-white/15 px-2 py-0.5 rounded-xs font-semibold">
                          SESI TERDEKAT • AKTIF
                        </span>
                      </div>
                      <h2 className="font-headline font-bold text-base mt-1">
                        {nearestSession.courseNama}
                      </h2>
                      <p className="text-xs text-light-primary-container mt-0.5">
                        {nearestSession.jamMulai} WIB •{' '}
                        {nearestSession.mode === 'offline'
                          ? `Offline di ${nearestSession.lokasi}`
                          : 'Online via Ruang Virtual'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/sesi/${nearestSession.id}`)}
                    className="px-3.5 py-2 rounded-lg bg-white text-light-primary font-label font-semibold text-xs hover:bg-light-primary-container transition-colors shrink-0 cursor-pointer"
                  >
                    Buka Ruang Sesi
                  </button>
                </div>
              ) : (
                <div className="bg-light-surface-lowest border border-dashed border-light-outline-variant rounded-xl p-4 sm:p-5 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-light-primary font-semibold block">
                      PENGINGAT SESI
                    </span>
                    <h2 className="font-headline font-bold text-sm text-light-on-surface mt-0.5">
                      Belum Ada Jadwal Terdekat
                    </h2>
                    <p className="text-xs text-light-on-surface-variant mt-0.5">
                      Buat sesi baru agar pengingat H-30 menit muncul di sini.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/buat-sesi')}
                    className="px-3.5 py-2 rounded-lg bg-light-primary text-white font-label font-semibold text-xs hover:bg-light-on-primary-container transition-colors shrink-0 cursor-pointer"
                  >
                    + Buat Sesi
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Summary Metrics & Quick Focus Now Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8 animate-entrance delay-1">
            <div className="bg-light-surface-lowest border border-light-outline-variant rounded-xl p-5 flex items-center justify-between gap-3">
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-label text-xs font-medium text-light-on-surface-variant">
                    Study Streak &amp; Jam
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-light-secondary-container text-light-on-secondary-container font-mono text-[11px] font-bold">
                    🔥 {user.streak_hari} Hari
                  </span>
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="font-display font-bold text-3xl text-light-on-surface tabular-nums">
                    {user.total_jam_belajar}
                  </span>
                  <span className="text-xs text-light-on-surface-variant font-medium">
                    jam fokus
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 w-full rounded-full bg-light-surface-high overflow-hidden">
                  <div
                    className="h-full rounded-full bg-light-primary transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.max(12, user.total_jam_belajar * 10))}%`,
                    }}
                  ></div>
                </div>
              </div>
              <svg className="w-12 h-12 -rotate-90 shrink-0" viewBox="0 0 44 44" aria-hidden="true">
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="#E8EEFF"
                  strokeWidth="4"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="18"
                  fill="none"
                  stroke="#C8001A"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray="113"
                  strokeDashoffset={Math.max(15, 113 - (Math.min(7, user.streak_hari || 1) / 7) * 113)}
                />
              </svg>
            </div>

            <div className="bg-light-surface-lowest border border-light-outline-variant rounded-xl p-5">
              <span className="font-label text-xs font-medium text-light-on-surface-variant block mb-1">
                Sesi yang Saya Buat
              </span>
              <div className="flex items-baseline justify-between mt-2">
                <span className="font-display font-bold text-3xl text-light-on-surface tabular-nums">
                  {myCreatedSessionIds.length}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-light-primary-container text-light-on-primary-container font-mono text-xs font-medium">
                  Host Aktif
                </span>
              </div>
            </div>

            <div className="bg-light-surface-lowest border border-light-outline-variant rounded-xl p-5">
              <span className="font-label text-xs font-medium text-light-on-surface-variant block mb-1">
                Sesi yang Saya Ikuti
              </span>
              <div className="flex items-baseline justify-between mt-2">
                <span className="font-display font-bold text-3xl text-light-on-surface tabular-nums">
                  {joinedSessionIds.length}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-semantic-success-container text-semantic-on-success-container font-mono text-xs font-medium">
                  Terdaftar
                </span>
              </div>
            </div>

            {/* Instant Drop-in Co-Working Room ("Fokus Sekarang") */}
            <div className="bg-light-primary-container/50 border border-light-primary/25 rounded-xl p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-light-primary">
                  DROP-IN • BODY DOUBLING
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-semantic-on-success-container">
                  <span className="w-2 h-2 rounded-full bg-semantic-success live-dot"></span>
                  {dropInSession.pesertaCount} Mahasiswa Live
                </span>
              </div>
              <div className="my-2">
                <p className="font-headline font-bold text-sm text-light-on-surface">
                  Ruang &ldquo;Fokus Sekarang&rdquo; 24/7
                </p>
                <p className="text-xs text-light-on-surface-variant">
                  Nugas bareng tanpa perlu buat jadwal.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDropInFocusNow}
                className="w-full py-1.5 px-3 rounded-lg bg-light-primary text-white font-label font-semibold text-xs hover:bg-light-on-primary-container transition-colors text-center cursor-pointer"
              >
                Masuk Ruang Hening
              </button>
            </div>
          </div>

          {/* Jam per Mata Kuliah Strip (Course Breakdown) */}
          <div className="bg-light-surface-lowest border border-light-outline-variant rounded-xl p-5 mb-8 animate-entrance delay-1">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-headline font-bold text-sm text-light-on-surface">
                  Jam Belajar per Mata Kuliah (Minggu Ini)
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Distribusi waktu belajar kamu berdasarkan sesi yang telah diselesaikan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/profil')}
                className="font-label font-semibold text-xs text-light-primary hover:underline cursor-pointer"
              >
                Lihat Statistik Lengkap
              </button>
            </div>
            {courseBreakdown.length === 0 ? (
              <div className="p-4 rounded-lg bg-light-surface border border-dashed border-light-outline-variant text-center">
                <p className="text-xs text-light-on-surface-variant">
                  Belum ada catatan jam belajar minggu ini. Progres per mata kuliah akan otomatis tercatat setelah kamu mengikuti sesi belajar.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                {courseBreakdown.slice(0, 3).map((item, idx) => (
                  <div
                    key={item.courseKode}
                    className="p-3 rounded-lg bg-light-surface border border-light-surface-high"
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-light-on-surface truncate">
                        {item.courseNama}
                      </span>
                      <span className="font-mono font-bold text-light-primary">
                        {item.totalHours} jam
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-light-surface-high overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          idx === 0
                            ? 'bg-light-primary'
                            : idx === 1
                            ? 'bg-light-secondary'
                            : 'bg-semantic-success'
                        }`}
                        style={{ width: `${item.percentageOfMax}%` }}
                      ></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2 Main Action Cards: Buat Sesi & Cari Sesi */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 animate-entrance delay-2">
            {/* Action Card 1: Buat Sesi */}
            <div className="card-interactive bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="w-11 h-11 rounded-xl bg-light-primary text-white flex items-center justify-center font-bold text-xl">
                    +
                  </div>
                  <span className="font-mono text-xs font-medium text-light-primary bg-light-primary-container px-2.5 py-1 rounded-md">
                    JADI HOST BELAJAR
                  </span>
                </div>
                <h2 className="font-headline font-bold text-xl text-light-on-surface mb-1.5">
                  Buat Sesi Belajar Baru
                </h2>
                <p className="font-body text-sm text-light-on-surface-variant leading-relaxed mb-6">
                  Atur mata kuliah Fasilkom, tentukan lokasi di Gedbarbar/Gedbar/Gedlam atau Google Meet, pilih kapasitas dan vibes belajar yang kamu inginkan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/buat-sesi')}
                className="w-full py-3 px-4 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white font-label font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Buat Sesi Sekarang</span>
              </button>
            </div>

            {/* Action Card 2: Cari & Join Sesi */}
            <div className="card-interactive bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="w-11 h-11 rounded-xl bg-light-secondary text-white flex items-center justify-center font-bold text-xl">
                    🔍
                  </div>
                  <span className="font-mono text-xs font-medium text-light-on-secondary-container bg-light-secondary-container px-2.5 py-1 rounded-md">
                    KALENDER &amp; FILTER MATKUL
                  </span>
                </div>
                <h2 className="font-headline font-bold text-xl text-light-on-surface mb-1.5">
                  Cari &amp; Join Sesi Teman
                </h2>
                <p className="font-body text-sm text-light-on-surface-variant leading-relaxed mb-6">
                  Eksplor jadwal sesi belajar dari kalender bulanan, filter berdasarkan mata kuliah SI, Ilkom, atau AI, dan lihat sisa kuota kursi yang tersedia.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/join-sesi')}
                className="w-full py-3 px-4 rounded-xl bg-light-surface-low hover:bg-light-surface-high border border-light-outline-variant text-light-on-surface font-label font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Eksplor Jadwal Sesi</span>
              </button>
            </div>
          </div>

          {/* Upcoming Study Sessions Section */}
          <div className="animate-entrance delay-3">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-headline font-bold text-lg text-light-on-surface">
                  Sesi Belajar Terdekat
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Daftar sesi yang akan berlangsung dalam 48 jam ke depan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/sesi-saya')}
                className="font-label font-semibold text-xs text-light-primary hover:underline cursor-pointer"
              >
                Lihat Semua di Sesi Saya
              </button>
            </div>

            {activeUpcoming.length === 0 ? (
              <div className="bg-light-surface-lowest border border-dashed border-light-outline-variant rounded-2xl p-8 text-center">
                <p className="font-headline font-bold text-base text-light-on-surface mb-1">
                  Belum Ada Sesi Belajar yang Dibuat
                </p>
                <p className="text-xs text-light-on-surface-variant max-w-md mx-auto mb-4">
                  Jadilah mahasiswa Fasilkom pertama yang membuat jadwal belajar bareng untuk kuis, praktikum, TP, atau persiapan ujian.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/buat-sesi')}
                  className="px-4 py-2.5 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white font-label font-semibold text-xs transition-colors cursor-pointer"
                >
                  + Buat Sesi Belajar Pertama
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {activeUpcoming.slice(0, 3).map((ses) => {
                  const cap = getCapacityStatus(ses.pesertaCount, ses.kapasitasMax);
                  return (
                    <div
                      key={ses.id}
                      className="card-interactive bg-light-surface-lowest border border-light-outline-variant rounded-xl p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-md font-label text-xs font-semibold ${
                              ses.mode === 'offline'
                                ? 'bg-light-secondary-container text-light-on-secondary-container'
                                : 'bg-light-primary-container text-light-on-primary-container'
                            }`}
                          >
                            {ses.mode === 'offline'
                              ? `Offline • ${ses.lokasi.split(' ')[0]}`
                              : 'Online • Google Meet'}
                          </span>
                          <span className="font-mono text-xs font-medium text-semantic-on-success-container bg-semantic-success-container px-2 py-0.5 rounded-md">
                            {ses.pesertaCount}/{ses.kapasitasMax} Kursi ({cap.label})
                          </span>
                        </div>
                        <span className="font-mono text-xs text-light-on-surface-variant block mb-0.5">
                          {ses.courseKode} • {ses.tagAkademik}
                        </span>
                        <h3 className="font-headline font-bold text-base text-light-on-surface mb-2">
                          {ses.courseNama}
                        </h3>
                        <p className="text-xs text-light-on-surface-variant line-clamp-2 mb-4">
                          {ses.deskripsi}
                        </p>
                      </div>

                      <div className="pt-3.5 border-t border-light-surface-high flex items-center justify-between">
                        <div className="text-xs text-light-on-surface-variant">
                          <span className="font-semibold text-light-on-surface block">
                            {ses.tanggal} • {ses.jamMulai} WIB
                          </span>
                          <span>Durasi {ses.durasiMenit} menit</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(`/sesi/${ses.id}`)}
                          className="px-3 py-1.5 rounded-lg bg-light-primary-container text-light-on-primary-container font-label font-semibold text-xs hover:bg-light-primary hover:text-white transition-colors cursor-pointer"
                        >
                          Detail
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>
    );
  };

  // ============================================================================
  // PAGE D: HALAMAN BUAT SESI (/buat-sesi)
  // ============================================================================
  const renderBuatSesiPage = () => {
    const selectedCourseObj =
      FASILKOM_COURSES.find((c) => c.kode === formSelectedCourseKode) ||
      FASILKOM_COURSES[0];

    return (
      <div className="min-h-screen flex flex-col bg-light-surface">
        {renderNavbar()}

        <main className="max-w-[1160px] w-full mx-auto px-6 py-8 flex-1">
          <div className="mb-6 animate-entrance">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-light-primary block mb-1">
              FORMULIR JADWAL KOLABORASI
            </span>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-light-on-surface tracking-tight">
              Buat Sesi Belajar Baru
            </h1>
            <p className="font-body text-sm text-light-on-surface-variant mt-1">
              Isi detail sesi belajar agar teman-teman Fasilkom UI dapat menemukan dan bergabung ke kelompok belajarmu.
            </p>
          </div>

          {formError && (
            <div className="mb-6 p-4 rounded-xl bg-light-secondary-container text-light-on-secondary-container text-xs font-semibold">
              {formError}
            </div>
          )}

          <form
            onSubmit={handleCreateSessionSubmit}
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-entrance delay-1"
          >
            {/* Left Form Column (8 Cols) */}
            <div className="lg:col-span-8 space-y-6">
              {/* Section 1: Mode & Lokasi */}
              <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6">
                <h2 className="font-headline font-bold text-base text-light-on-surface mb-4">
                  1. Mode &amp; Lokasi Belajar
                </h2>

                <div className="grid grid-cols-2 gap-3 mb-5">
                  <button
                    type="button"
                    onClick={() => setFormMode('offline')}
                    className={`p-3.5 rounded-xl border-2 text-left cursor-pointer transition-all ${
                      formMode === 'offline'
                        ? 'border-light-primary bg-light-primary-container/30'
                        : 'border-light-outline-variant bg-light-surface hover:bg-light-surface-low'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-headline font-bold text-sm text-light-on-surface">
                        Mode Offline
                      </span>
                      <span className="text-xs font-mono font-semibold text-light-secondary">
                        Tatap Muka
                      </span>
                    </div>
                    <p className="text-xs text-light-on-surface-variant">
                      Gedbarbar, Gedbar, Gedlam, atau Google Maps
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFormMode('online')}
                    className={`p-3.5 rounded-xl border-2 text-left cursor-pointer transition-all ${
                      formMode === 'online'
                        ? 'border-light-primary bg-light-primary-container/30'
                        : 'border-light-outline-variant bg-light-surface hover:bg-light-surface-low'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-headline font-bold text-sm text-light-on-surface">
                        Mode Online
                      </span>
                      <span className="text-xs font-mono font-semibold text-light-primary">
                        Daring
                      </span>
                    </div>
                    <p className="text-xs text-light-on-surface-variant">
                      Google Meet, Zoom, atau Discord
                    </p>
                  </button>
                </div>

                {formMode === 'offline' ? (
                  <OfflineLocationPicker
                    value={{
                      lokasi: formLokasiGedung,
                      lat: formLokasiLat,
                      lng: formLokasiLng,
                      mapsUrl: formLokasiMapsUrl,
                    }}
                    onChange={(nextLoc) => {
                      setFormLokasiGedung(nextLoc.lokasi);
                      setFormLokasiLat(nextLoc.lat);
                      setFormLokasiLng(nextLoc.lng);
                      setFormLokasiMapsUrl(nextLoc.mapsUrl);
                    }}
                  />
                ) : (
                  <div>
                    <label className="block font-label font-semibold text-xs text-light-on-surface mb-2">
                      Tautan Ruang Virtual (Google Meet / Zoom)
                    </label>
                    <input
                      type="url"
                      value={formMeetUrl}
                      onChange={(e) => setFormMeetUrl(e.target.value)}
                      placeholder="https://meet.google.com/..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface border border-light-outline-variant font-mono text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
                    />
                  </div>
                )}
              </div>

              {/* Section 2: Mata Kuliah Fasilkom UI (Filter Jurusan + Searchable Dropdown) */}
              <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6">
                <h2 className="font-headline font-bold text-base text-light-on-surface mb-4">
                  2. Pilih Mata Kuliah Fasilkom UI
                </h2>

                {/* Filter Jurusan Chips */}
                <div className="mb-4">
                  <span className="block font-label font-semibold text-xs text-light-on-surface mb-2">
                    Filter Program Studi
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { code: 'ALL', label: 'Semua Jurusan' },
                        { code: 'SI', label: 'Sistem Informasi' },
                        { code: 'IK', label: 'Ilmu Komputer' },
                        { code: 'AI', label: 'Kecerdasan Buatan' },
                      ] as const
                    ).map((chip) => (
                      <button
                        key={chip.code}
                        type="button"
                        onClick={() => setFormJurusanFilter(chip.code)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          formJurusanFilter === chip.code
                            ? 'bg-light-primary text-white border-light-primary'
                            : 'bg-light-surface border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search Input & Course Dropdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
                      Cari Nama / Kode Mata Kuliah
                    </label>
                    <input
                      type="text"
                      value={formCourseSearch}
                      onChange={(e) => setFormCourseSearch(e.target.value)}
                      placeholder="Ketik mis. Struktur Data, PBP, Machine Learning..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
                    />
                  </div>

                  <div>
                    <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
                      Daftar Mata Kuliah ({filteredFormCourses.length} Tersedia)
                    </label>
                    <select
                      value={formSelectedCourseKode}
                      onChange={(e) => setFormSelectedCourseKode(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface border border-light-outline-variant text-xs font-medium text-light-on-surface focus:outline-hidden focus:border-light-primary"
                    >
                      {filteredFormCourses.map((c) => (
                        <option key={c.id} value={c.kode}>
                          [{c.kode}] {c.nama} ({c.jurusanLabel})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Tag Akademik */}
                <div>
                  <span className="block font-label font-semibold text-xs text-light-on-surface mb-2">
                    Tujuan / Tag Akademik Sesi
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        'Persiapan Quiz',
                        'Praktikum',
                        'TP',
                        'UTS/UAS',
                        'Review Materi',
                      ] as AcademicTag[]
                    ).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setFormTagAkademik(tag)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          formTagAkademik === tag
                            ? 'bg-light-secondary text-white border-light-secondary'
                            : 'bg-light-surface border-light-outline-variant text-light-on-surface'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Section 3: Jadwal, Kapasitas & Durasi */}
              <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6">
                <h2 className="font-headline font-bold text-base text-light-on-surface mb-4">
                  3. Waktu, Kapasitas &amp; Durasi (Minimal 30 Menit)
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                  <div>
                    <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
                      Tanggal Sesi
                    </label>
                    <input
                      type="date"
                      value={formTanggal}
                      onChange={(e) => setFormTanggal(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-light-surface border border-light-outline-variant text-xs text-light-on-surface"
                    />
                  </div>

                  <div>
                    <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
                      Jam Mulai (WIB)
                    </label>
                    <input
                      type="time"
                      value={formJamMulai}
                      onChange={(e) => setFormJamMulai(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-light-surface border border-light-outline-variant text-xs text-light-on-surface"
                    />
                  </div>

                  <div>
                    <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
                      Kapasitas (2–20 Orang)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={formKapasitas}
                      onChange={(e) => setFormKapasitas(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-light-surface border border-light-outline-variant text-xs text-light-on-surface"
                    />
                  </div>

                  <div>
                    <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
                      Durasi (Menit, Min 30)
                    </label>
                    <select
                      value={formDurasi}
                      onChange={(e) => setFormDurasi(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg bg-light-surface border border-light-outline-variant text-xs text-light-on-surface"
                    >
                      <option value={30}>30 Menit (1 Pomodoro)</option>
                      <option value={60}>60 Menit (1 Jam)</option>
                      <option value={90}>90 Menit (1.5 Jam)</option>
                      <option value={120}>120 Menit (2 Jam)</option>
                      <option value={180}>180 Menit (3 Jam)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
                    Deskripsi &amp; Topik yang Akan Dibahas
                  </label>
                  <textarea
                    rows={3}
                    value={formDeskripsi}
                    onChange={(e) => setFormDeskripsi(e.target.value)}
                    placeholder="Contoh: Bahas soal kuis Graph tahun lalu dan latihan trace BFS/DFS..."
                    className="w-full px-3.5 py-2.5 rounded-lg bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
                  />
                </div>
              </div>

              {/* Section 4: 3 Pilihan Vibes Belajar */}
              <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6">
                <h2 className="font-headline font-bold text-base text-light-on-surface mb-4">
                  4. Pilih Vibes Belajar
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {[
                    {
                      id: 'lagu' as SessionVibe,
                      icon: '🎵',
                      title: 'Pakai lagu',
                      desc: 'Santai sambil mendengarkan musik / lo-fi bersama.',
                    },
                    {
                      id: 'mute' as SessionVibe,
                      icon: '🤫',
                      title: 'Tenang, semua di-mute',
                      desc: 'Fokus hening penuh (Body Doubling) tanpa obrolan suara.',
                    },
                    {
                      id: 'diskusi' as SessionVibe,
                      icon: '💬',
                      title: 'Diskusi, boleh tanya dan ngobrol',
                      desc: 'Aktif tanya jawab, bedah soal, dan Feynman teach-back.',
                    },
                  ].map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setFormVibes(v.id)}
                      className={`p-4 rounded-xl border-2 text-left cursor-pointer transition-all ${
                        formVibes === v.id
                          ? 'border-light-primary bg-light-primary-container/40'
                          : 'border-light-outline-variant bg-light-surface hover:bg-light-surface-low'
                      }`}
                    >
                      <div className="text-xl mb-2">{v.icon}</div>
                      <p className="font-headline font-bold text-xs text-light-on-surface mb-1">
                        {v.title}
                      </p>
                      <p className="text-[11px] text-light-on-surface-variant leading-relaxed">
                        {v.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Live Preview Card (4 Cols) */}
            <aside className="lg:col-span-4 sticky top-24">
              <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6 shadow-xs">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-light-primary block mb-2">
                  PRATINJAU KARTU SESI
                </span>
                <div className="p-4 rounded-xl bg-light-surface border border-light-surface-high mb-5">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                        formMode === 'offline'
                          ? 'bg-light-secondary-container text-light-on-secondary-container'
                          : 'bg-light-primary-container text-light-on-primary-container'
                      }`}
                    >
                      {formMode === 'offline' ? 'Offline' : 'Online'}
                    </span>
                    <span className="font-mono text-xs font-semibold text-semantic-on-success-container bg-semantic-success-container px-2 py-0.5 rounded-md">
                      1/{formKapasitas} Kursi
                    </span>
                  </div>
                  <p className="font-mono text-xs text-light-on-surface-variant">
                    {selectedCourseObj.kode} • {formTagAkademik}
                  </p>
                  <h3 className="font-headline font-bold text-base text-light-on-surface mt-0.5">
                    {selectedCourseObj.nama}
                  </h3>
                  <p className="text-xs text-light-on-surface-variant mt-2">
                    📍 {formMode === 'offline' ? formLokasiGedung : formMeetUrl}
                  </p>
                  {formMode === 'offline' && (
                    <a
                      href={buildOfflineSessionMapsUrl({
                        lokasi: formLokasiGedung,
                        lokasiLat: formLokasiLat,
                        lokasiLng: formLokasiLng,
                        lokasiMapsUrl: formLokasiMapsUrl,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-1.5 text-xs font-semibold text-light-primary hover:underline"
                    >
                      <span>🗺️</span> Buka Titik di Google Maps ({formLokasiLat.toFixed(4)}, {formLokasiLng.toFixed(4)}) ↗
                    </a>
                  )}
                  <p className="text-xs text-light-on-surface-variant mt-1">
                    🗓️ {formTanggal} • {formJamMulai} WIB ({formDurasi} menit)
                  </p>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 px-4 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white font-label font-semibold text-sm transition-colors cursor-pointer shadow-xs"
                >
                  Terbitkan Sesi Belajar
                </button>
              </div>
            </aside>
          </form>
        </main>
      </div>
    );
  };

  // ============================================================================
  // PAGE E: HALAMAN CARI & JOIN SESI (/join-sesi)
  // ============================================================================
  const renderJoinSesiPage = () => {
    const filteredSessions = sessions.filter((s) => {
      if (s.isDropIn) return false;
      if (joinModeFilter !== 'ALL' && s.mode !== joinModeFilter) return false;
      if (joinJurusanFilter !== 'ALL' && s.jurusan !== joinJurusanFilter) return false;
      if (joinLabOrClusterFilter !== 'ALL') {
        const matchedCurriculumCourse = ALL_CURRICULUM_2024_COURSES.find(
          (c) =>
            c.course_name.toLowerCase() === s.courseNama.toLowerCase() &&
            (joinJurusanFilter === 'ALL' ||
              c.program_id === (joinJurusanFilter === 'AI' ? 'KA' : joinJurusanFilter))
        );
        if (!matchedCurriculumCourse) return false;
        const matchesLab = matchedCurriculumCourse.laboratories.includes(
          joinLabOrClusterFilter
        );
        const matchesCluster =
          matchedCurriculumCourse.course_group === joinLabOrClusterFilter;
        if (!matchesLab && !matchesCluster) return false;
      }
      if (joinOnlyAvailable && s.pesertaCount >= s.kapasitasMax) return false;
      if (selectedCampusSpotId) {
        const loc = s.lokasi.toLowerCase();
        if (selectedCampusSpotId === 'gedbarbar' && !loc.includes('gedbarbar'))
          return false;
        if (
          selectedCampusSpotId === 'gedbar' &&
          (!loc.includes('gedbar') || loc.includes('gedbarbar'))
        )
          return false;
        if (
          selectedCampusSpotId === 'gedlam' &&
          !loc.includes('gedlam') &&
          !loc.includes('perpus')
        )
          return false;
        if (selectedCampusSpotId === 'kantin' && !loc.includes('kantin'))
          return false;
      }
      if (joinSearchQuery.trim()) {
        const q = joinSearchQuery.toLowerCase();
        const hay = `${s.courseKode} ${s.courseNama} ${s.lokasi} ${s.tagAkademik} ${s.hostNama}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const labAndClusterOptions: Array<{ code: string; label: string }> = [
      ...SI_LABORATORIES.map((l) => ({
        code: l.code,
        label: `Lab SI · ${l.code} (${l.name})`,
      })),
      ...IK_LABORATORIES.filter(
        (ikLab) => !SI_LABORATORIES.some((siLab) => siLab.code === ikLab.code)
      ).map((l) => ({
        code: l.code,
        label: `Lab IK · ${l.code} (${l.name})`,
      })),
      ...(PROGRAM_CURRICULUM_SUMMARIES.KA.credit_composition.ka_clusters || []).map(
        (c) => ({
          code: c.group_code,
          label: `Rumpun KA · ${c.group_label}`,
        })
      ),
    ];

    return (
      <div className="min-h-screen flex flex-col bg-light-surface">
        {renderNavbar()}

        <main className="max-w-[1280px] w-full mx-auto px-6 py-8 flex-1">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6 animate-entrance">
            <div>
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-light-primary block mb-1">
                EKSPLORASI JADWAL BELAJAR
              </span>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-light-on-surface tracking-tight">
                Cari &amp; Join Sesi Belajar
              </h1>
              <p className="font-body text-sm text-light-on-surface-variant mt-1">
                Pilih tanggal di kalender atau filter mata kuliah, jurusan, dan laboratorium kurikulum untuk melihat sesi belajar yang tersedia.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate('/buat-sesi')}
              className="px-4 py-2.5 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white font-label font-semibold text-xs inline-flex items-center gap-2 transition-colors self-start md:self-auto cursor-pointer"
            >
              <span>+ Buat Sesi Baru</span>
            </button>
          </div>

          {/* Live Fasilkom Campus Spot Status Bar */}
          <div className="bg-light-surface-lowest border border-light-outline-variant rounded-xl p-4 mb-6 animate-entrance delay-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-semantic-success live-dot"></span>
                <span className="font-headline font-bold text-xs text-light-on-surface uppercase tracking-wider">
                  Status Spot Kampus Fasilkom (Live):
                </span>
                {selectedCampusSpotId && (
                  <button
                    type="button"
                    onClick={() => setSelectedCampusSpotId(null)}
                    className="text-xs font-semibold text-light-secondary hover:underline cursor-pointer ml-2"
                  >
                    Reset Filter Spot ✕
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                {spotStatuses.map((spot) => (
                  <button
                    key={spot.spotId}
                    type="button"
                    onClick={() =>
                      setSelectedCampusSpotId((prev) =>
                        prev === spot.spotId ? null : spot.spotId
                      )
                    }
                    className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer transition-colors ${
                      selectedCampusSpotId === spot.spotId
                        ? 'bg-light-primary text-white border-light-primary'
                        : 'bg-light-surface border-light-surface-high text-light-on-surface'
                    }`}
                  >
                    {spot.nama}:{' '}
                    <strong
                      className={
                        selectedCampusSpotId === spot.spotId
                          ? 'text-white'
                          : spot.statusLabel === 'Ramai'
                          ? 'text-semantic-on-warning-container'
                          : spot.statusLabel === 'Tenang'
                          ? 'text-light-primary'
                          : 'text-semantic-on-success-container'
                      }
                    >
                      {spot.statusLabel} ({spot.activeSessionCount} sesi aktif)
                    </strong>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Interactive Google Maps Platform Campus Spot Viewer */}
          <div className="mb-6 animate-entrance delay-1">
            <FasilkomCampusMap
              spotStatuses={spotStatuses}
              selectedSpotId={selectedCampusSpotId}
              onSelectSpot={(_spotName, spotId) => {
                setSelectedCampusSpotId((prev) => (prev === spotId ? null : spotId));
              }}
            />
          </div>

          {/* Search & Curriculum Filter Strip */}
          <div className="bg-light-surface-lowest border border-light-outline-variant rounded-xl p-4 mb-6 space-y-3 animate-entrance delay-1">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <div className="md:col-span-5 relative">
                <input
                  type="text"
                  value={joinSearchQuery}
                  onChange={(e) => setJoinSearchQuery(e.target.value)}
                  placeholder="Cari nama mata kuliah, kode, atau lokasi..."
                  className="w-full px-3.5 py-2 rounded-lg bg-light-surface border border-light-outline-variant text-sm text-light-on-surface focus:outline-hidden focus:border-light-primary"
                />
              </div>

              <div className="md:col-span-7 flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'ALL', label: 'Semua Mode' },
                    { id: 'offline', label: 'Offline (Kampus)' },
                    { id: 'online', label: 'Online' },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setJoinModeFilter(chip.id)}
                    className={`px-3 py-1.5 rounded-lg font-label text-xs font-semibold cursor-pointer ${
                      joinModeFilter === chip.id
                        ? 'bg-light-primary text-white'
                        : 'bg-light-surface-low text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setJoinOnlyAvailable((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg font-label text-xs font-semibold cursor-pointer border ${
                    joinOnlyAvailable
                      ? 'bg-semantic-success text-white border-semantic-success'
                      : 'bg-light-surface-low border-transparent text-light-on-surface-variant'
                  }`}
                >
                  Hanya yang Tersedia
                </button>
              </div>
            </div>

            {/* Integrated Curriculum Filter Row: Program Studi (SI, IK, KA) & Laboratorium / Rumpun KA */}
            <div className="pt-3 border-t border-light-surface-high flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[11px] font-semibold text-light-on-surface-variant mr-1">
                  KURIKULUM PRODI:
                </span>
                {(
                  [
                    { id: 'ALL' as const, label: 'Semua Prodi' },
                    { id: 'SI' as const, label: 'SI (Sistem Informasi)' },
                    { id: 'IK' as const, label: 'IK (Ilmu Komputer)' },
                    { id: 'AI' as const, label: 'KA (Kecerdasan Artifisial)' },
                  ]
                ).map((prodiChip) => (
                  <button
                    key={prodiChip.id}
                    type="button"
                    onClick={() => setJoinJurusanFilter(prodiChip.id)}
                    className={`px-2.5 py-1 rounded-lg font-label text-xs font-semibold cursor-pointer transition-colors ${
                      joinJurusanFilter === prodiChip.id
                        ? 'bg-light-primary text-white'
                        : 'bg-light-surface text-light-on-surface-variant border border-light-outline-variant hover:text-light-on-surface'
                    }`}
                  >
                    {prodiChip.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="join-lab-cluster-select"
                  className="font-mono text-[11px] font-semibold text-light-on-surface-variant whitespace-nowrap"
                >
                  LAB / RUMPUN:
                </label>
                <select
                  id="join-lab-cluster-select"
                  value={joinLabOrClusterFilter}
                  onChange={(e) => setJoinLabOrClusterFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
                >
                  <option value="ALL">Semua Laboratorium &amp; Rumpun</option>
                  {labAndClusterOptions.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Main Grid: Calendar (4 Cols) + Session Cards (8 Cols) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Interactive Monthly Calendar */}
            <aside className="lg:col-span-4 bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-5 animate-entrance delay-2">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-headline font-bold text-base text-light-on-surface">
                  Kalender Sesi
                </h2>
                <span className="font-mono text-xs text-light-primary font-semibold">
                  Jadwal Aktif
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center font-mono text-[11px] font-semibold text-light-on-surface-variant mb-2">
                <div>SEN</div>
                <div>SEL</div>
                <div>RAB</div>
                <div>KAM</div>
                <div>JUM</div>
                <div>SAB</div>
                <div>MIN</div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center font-mono text-xs">
                {[13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26].map(
                  (day) => {
                    const isSelected = joinSelectedDay === day;
                    const hasSessions = sessions.some(
                      (s) =>
                        !s.isDropIn &&
                        Number((s.tanggal || '').split('-')[2]) === day
                    );
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          setJoinSelectedDay((prev) => (prev === day ? null : day))
                        }
                        className={`py-2 rounded-lg font-semibold relative cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-light-primary text-white font-bold shadow-xs'
                            : 'hover:bg-light-surface-low text-light-on-surface'
                        }`}
                      >
                        {day}
                        {hasSessions && (
                          <span
                            className={`w-1.5 h-1.5 rounded-full mx-auto mt-0.5 block ${
                              isSelected ? 'bg-white' : 'bg-light-secondary'
                            }`}
                          ></span>
                        )}
                      </button>
                    );
                  }
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-light-surface-high flex items-center justify-between text-xs text-light-on-surface-variant">
                <span>Menampilkan {filteredSessions.length} sesi</span>
                <button
                  type="button"
                  onClick={() => {
                    setJoinSelectedDay(null);
                    setJoinModeFilter('ALL');
                    setJoinJurusanFilter('ALL');
                    setJoinLabOrClusterFilter('ALL');
                    setJoinSearchQuery('');
                    setSelectedCampusSpotId(null);
                  }}
                  className="font-semibold text-light-primary hover:underline cursor-pointer"
                >
                  Tampilkan Semua
                </button>
              </div>
            </aside>

            {/* Session Cards List */}
            <section className="lg:col-span-8 space-y-4 animate-entrance delay-2">
              {filteredSessions.length === 0 ? (
                <div className="bg-light-surface-lowest border border-dashed border-light-outline-variant rounded-2xl p-10 text-center">
                  <p className="font-headline font-bold text-base text-light-on-surface mb-1">
                    Belum Ada Sesi Belajar yang Tersedia
                  </p>
                  <p className="text-xs text-light-on-surface-variant max-w-md mx-auto mb-5">
                    Belum ada mahasiswa yang menerbitkan jadwal sesi belajar. Yuk buat sesi belajar pertamamu dan ajak teman-teman Fasilkom bergabung!
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/buat-sesi')}
                    className="px-4 py-2.5 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white font-label font-semibold text-xs transition-colors cursor-pointer"
                  >
                    + Buat Sesi Belajar Baru
                  </button>
                </div>
              ) : (
                filteredSessions.map((ses) => {
                  const cap = getCapacityStatus(ses.pesertaCount, ses.kapasitasMax);
                  const isJoined = joinedSessionIds.includes(ses.id);

                  return (
                    <div
                      key={ses.id}
                      className="card-interactive bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-md font-label text-xs font-semibold ${
                              ses.mode === 'offline'
                                ? 'bg-light-secondary-container text-light-on-secondary-container'
                                : 'bg-light-primary-container text-light-on-primary-container'
                            }`}
                          >
                            {ses.mode === 'offline' ? 'Offline' : 'Online'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-light-surface-low font-mono text-xs font-semibold text-light-on-surface">
                            {ses.courseKode}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-light-surface-low text-xs font-medium text-light-on-surface-variant">
                            {ses.tagAkademik}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-md font-mono text-xs font-bold ${
                              cap.badgeVariant === 'danger'
                                ? 'bg-light-secondary-container text-light-on-secondary-container'
                                : cap.badgeVariant === 'warning'
                                ? 'bg-semantic-warning-container text-semantic-on-warning-container'
                                : 'bg-semantic-success-container text-semantic-on-success-container'
                            }`}
                          >
                            {ses.pesertaCount}/{ses.kapasitasMax} • {cap.label}
                          </span>
                        </div>

                        <h3 className="font-headline font-bold text-lg text-light-on-surface">
                          {ses.courseNama}
                        </h3>
                        <p className="text-xs text-light-on-surface-variant leading-relaxed">
                          {ses.deskripsi}
                        </p>

                        <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-light-on-surface-variant">
                          <span>👤 Host: {ses.hostNama}</span>
                          <span>📍 {ses.lokasi}</span>
                          {ses.mode === 'offline' && (
                            <a
                              href={buildOfflineSessionMapsUrl(ses)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-light-primary hover:underline"
                            >
                              <span>🗺️</span> Buka di Google Maps ↗
                            </a>
                          )}
                          <span>
                            🕒 {ses.tanggal} • {ses.jamMulai} WIB ({ses.durasiMenit}m)
                          </span>
                        </div>
                      </div>

                      <div className="flex sm:flex-col gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={cap.isFull && !isJoined}
                          onClick={() => handleJoinSession(ses)}
                          className={`px-4 py-2.5 rounded-xl font-label font-semibold text-xs transition-colors cursor-pointer ${
                            isJoined
                              ? 'bg-semantic-success text-white'
                              : cap.isFull
                              ? 'bg-light-surface-high text-light-on-surface-variant cursor-not-allowed'
                              : 'bg-light-primary hover:bg-light-on-primary-container text-white'
                          }`}
                        >
                          {isJoined ? 'Masuk Ruang' : cap.isFull ? 'Penuh' : 'Join Sesi'}
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/sesi/${ses.id}`)}
                          className="px-4 py-2 rounded-xl bg-light-surface-low hover:bg-light-surface-high text-light-on-surface font-label font-semibold text-xs transition-colors cursor-pointer"
                        >
                          Detail
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        </main>
      </div>
    );
  };

  // ============================================================================
  // PAGE F: HALAMAN SESI SAYA (/sesi-saya)
  // ============================================================================
  const renderSesiSayaPage = () => {
    const createdList = sessions.filter((s) =>
      myCreatedSessionIds.includes(s.id)
    );
    const joinedList = sessions.filter((s) => joinedSessionIds.includes(s.id));

    return (
      <div className="min-h-screen flex flex-col bg-light-surface">
        {renderNavbar()}

        <main className="max-w-[1280px] w-full mx-auto px-6 py-8 flex-1 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 animate-entrance">
            <div>
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-light-primary block mb-1">
                MANAJEMEN JADWAL &amp; RETENSI MATERI
              </span>
              <h1 className="font-display font-bold text-2xl sm:text-3xl text-light-on-surface tracking-tight">
                Sesi Belajar Saya
              </h1>
            </div>
            <button
              type="button"
              onClick={() => navigate('/buat-sesi')}
              className="px-4 py-2.5 rounded-xl bg-light-primary text-white font-label font-semibold text-xs cursor-pointer"
            >
              + Buat Sesi Baru
            </button>
          </div>

          {/* Spaced Repetition Review Prompt (H+1, H+3, H+7) */}
          <section className="bg-light-primary-container/55 border border-light-primary/25 rounded-2xl p-6 animate-entrance delay-1">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <span className="font-mono text-xs font-bold uppercase tracking-wider text-light-primary">
                  🧠 WAKTUNYA SPACED REVIEW (RETENSI OPTIMAL H+1 / H+3 / H+7)
                </span>
                <h2 className="font-headline font-bold text-lg text-light-on-surface mt-0.5">
                  Jadwalkan Sesi Review Singkat 30 Menit
                </h2>
                <p className="text-xs text-light-on-surface-variant">
                  Berdasarkan riwayat StudyLog kamu, rekomendasi review H+1, H+3, dan H+7 akan muncul otomatis setelah kamu menyelesaikan sesi belajar.
                </p>
              </div>
            </div>

            {spacedReviews.length === 0 ? (
              <div className="bg-white/80 border border-dashed border-light-primary/30 rounded-xl p-5 text-center">
                <p className="text-xs text-light-on-surface-variant">
                  Belum ada topik yang perlu di-review saat ini. Ikuti atau buat sesi belajar pertamamu untuk mulai mencatat progres retensi materi!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {spacedReviews.map((item) => (
                  <div
                    key={item.logId}
                    className="bg-white border border-light-outline-variant rounded-xl p-4 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-xs font-bold text-light-primary">
                          {item.courseKode}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-light-secondary-container text-light-on-secondary-container font-mono text-xs font-bold">
                          Interval {item.intervalLabel}
                        </span>
                      </div>
                      <h3 className="font-headline font-bold text-sm text-light-on-surface">
                        {item.courseNama}
                      </h3>
                      <p className="text-xs text-light-on-surface-variant mt-1">
                        Topik: {item.topik} (Dipelajari {item.tanggalBelajar})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleQuickCreateSpacedReview(
                          item.courseKode,
                          item.courseNama,
                          item.topik
                        )
                      }
                      className="mt-4 w-full py-2 px-3 rounded-lg bg-light-primary text-white font-label font-semibold text-xs hover:bg-light-on-primary-container transition-colors cursor-pointer"
                    >
                      ⚡ Buat Sesi Review 30m (1-Klik)
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Two Columns: Sesi yang Saya Buat & Sesi yang Saya Ikuti */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-entrance delay-2">
            {/* Sesi yang Saya Buat */}
            <section className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6">
              <h2 className="font-headline font-bold text-lg text-light-on-surface mb-4">
                Sesi yang Saya Buat ({createdList.length})
              </h2>
              <div className="space-y-4">
                {createdList.length === 0 ? (
                  <p className="text-xs text-light-on-surface-variant">
                    Kamu belum membuat sesi belajar aktif.
                  </p>
                ) : (
                  createdList.map((ses) => (
                    <div
                      key={ses.id}
                      className="p-4 rounded-xl bg-light-surface border border-light-surface-high flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-xs font-semibold text-light-primary">
                            {ses.courseKode} • {ses.mode.toUpperCase()}
                          </span>
                          <span className="font-mono text-xs text-light-on-surface-variant">
                            {ses.pesertaCount}/{ses.kapasitasMax} Peserta
                          </span>
                        </div>
                        <h3 className="font-headline font-bold text-base text-light-on-surface">
                          {ses.courseNama}
                        </h3>
                        <p className="text-xs text-light-on-surface-variant mt-0.5">
                          {ses.tanggal} • {ses.jamMulai} WIB • {ses.lokasi}
                        </p>
                        {ses.mode === 'offline' && (
                          <a
                            href={buildOfflineSessionMapsUrl(ses)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 mt-1 text-xs font-semibold text-light-primary hover:underline"
                          >
                            <span>🗺️</span> Buka Titik di Google Maps ↗
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-light-outline-variant">
                        <button
                          type="button"
                          onClick={() => navigate(`/sesi/${ses.id}`)}
                          className="flex-1 py-2 px-3 rounded-lg bg-light-primary text-white font-label font-semibold text-xs cursor-pointer"
                        >
                          Buka Ruang Sesi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelSession(ses.id)}
                          className="py-2 px-3 rounded-lg bg-light-secondary-container text-light-on-secondary-container font-label font-semibold text-xs cursor-pointer"
                        >
                          Batalkan
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Sesi yang Saya Ikuti */}
            <section className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6">
              <h2 className="font-headline font-bold text-lg text-light-on-surface mb-4">
                Sesi yang Saya Ikuti ({joinedList.length})
              </h2>
              <div className="space-y-4">
                {joinedList.length === 0 ? (
                  <p className="text-xs text-light-on-surface-variant">
                    Kamu belum mengikuti sesi belajar.
                  </p>
                ) : (
                  joinedList.map((ses) => (
                    <div
                      key={ses.id}
                      className="p-4 rounded-xl bg-light-surface border border-light-surface-high flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-xs font-semibold text-light-primary">
                            {ses.courseKode} • Host: {ses.hostNama}
                          </span>
                          <span className="font-mono text-xs text-semantic-on-success-container">
                            Terdaftar
                          </span>
                        </div>
                        <h3 className="font-headline font-bold text-base text-light-on-surface">
                          {ses.courseNama}
                        </h3>
                        <p className="text-xs text-light-on-surface-variant mt-0.5">
                          {ses.tanggal} • {ses.jamMulai} WIB • {ses.lokasi}
                        </p>
                        {ses.mode === 'offline' && (
                          <a
                            href={buildOfflineSessionMapsUrl(ses)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 mt-1 text-xs font-semibold text-light-primary hover:underline"
                          >
                            <span>🗺️</span> Buka Titik di Google Maps ↗
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-light-outline-variant">
                        <button
                          type="button"
                          onClick={() => navigate(`/sesi/${ses.id}`)}
                          className="flex-1 py-2 px-3 rounded-lg bg-light-primary text-white font-label font-semibold text-xs cursor-pointer"
                        >
                          Masuk Ruang Belajar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleLeaveSession(ses.id)}
                          className="py-2 px-3 rounded-lg bg-light-surface-high text-light-on-surface font-label font-semibold text-xs cursor-pointer"
                        >
                          Keluar
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </main>
      </div>
    );
  };

  // ============================================================================
  // PAGE G: HALAMAN PROFIL (/profil)
  // ============================================================================
  const renderProfilPage = () => {
    const heatmapDays = [
      '7 Apr',
      '8 Apr',
      '9 Apr',
      '10 Apr',
      '11 Apr',
      '12 Apr',
      '13 Apr',
      '14 Apr',
      '15 Apr',
      '16 Apr',
      '17 Apr',
      '18 Apr',
      '19 Apr',
      '20 Apr',
    ].map((label) => ({
      label,
      level: 0,
    }));

    return (
      <div className="min-h-screen flex flex-col bg-light-surface">
        {renderNavbar()}

        <main className="max-w-[1160px] w-full mx-auto px-6 py-8 flex-1 space-y-6">
          {/* Profile Identity Header Card */}
          <section className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 animate-entrance">
            <div className="flex items-center gap-5">
              <div className="w-16 h-16 rounded-2xl bg-light-primary text-white font-display font-bold text-2xl flex items-center justify-center shadow-xs">
                {user.nama
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h1 className="font-display font-bold text-2xl text-light-on-surface">
                    {user.nama}
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-md bg-semantic-success-container text-semantic-on-success-container font-mono text-xs font-semibold">
                    ✓ Mahasiswa Terverifikasi ({user.email})
                  </span>
                </div>
                <p className="text-sm text-light-on-surface-variant">
                  Program Studi {JURUSAN_MAP[user.prodi]} • Angkatan {user.angkatan} • Fakultas Ilmu Komputer UI
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-2.5">
                  <span className="px-3 py-1 rounded-lg bg-light-primary-container text-light-on-primary-container font-label text-xs font-bold">
                    🏅 Tutor Sebaya Aktif ({user.helpful_count}x Membantu Teman)
                  </span>
                  <span className="px-3 py-1 rounded-lg bg-light-secondary-container text-light-on-secondary-container font-label text-xs font-bold">
                    🔥 Study Streak {user.streak_hari} Hari
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
              <button
                type="button"
                onClick={() => {
                  setIsFirstTimeOnboarding(false);
                  setIsOnboardingModalOpen(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white font-label font-semibold text-xs transition-colors cursor-pointer btn-magnetic"
              >
                Edit Profil (Nama, Jurusan &amp; Angkatan)
              </button>
              <button
                type="button"
                onClick={() => {
                  const exportPayload = {
                    exportedAt: new Date().toISOString(),
                    standard: 'UU No. 27 Tahun 2022 (Pelindungan Data Pribadi)',
                    profil: user,
                    sesiDibuat: myCreatedSessionIds,
                    sesiDiikuti: joinedSessionIds,
                    studyLogs,
                  };
                  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `ruangbareng-data-${user.uid}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast('Data pribadi akademik berhasil diekspor (JSON) sesuai UU PDP.');
                }}
                className="px-3.5 py-2.5 rounded-xl bg-light-surface-low hover:bg-light-surface-high border border-light-outline-variant font-label font-semibold text-xs text-light-on-surface transition-colors cursor-pointer"
              >
                Ekspor Data (UU PDP)
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    window.sessionStorage.removeItem('ruangbareng_session_user');
                  } catch {
                    // Ignore storage error
                  }
                  await auth.signOut().catch(() => {});
                  await fetch('/auth/logout', { method: 'POST' }).catch(() => {});
                  showToast('Kamu telah keluar dari sesi akun RuangBareng.');
                  navigate('/login');
                }}
                className="px-4 py-2.5 rounded-xl bg-light-secondary-container hover:bg-light-secondary hover:text-white text-light-on-secondary-container font-label font-semibold text-xs transition-colors cursor-pointer"
              >
                Keluar (Logout)
              </button>
            </div>
          </section>

          {/* Motion Accessibility Preferences Bar (Section 22.14) */}
          <section className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-entrance">
            <div>
              <span className="font-mono text-xs font-semibold text-light-primary block">
                PREFERENSI MOTION &amp; AKSESIBILITAS (WCAG 2.2 AA)
              </span>
              <h2 className="font-headline font-bold text-base text-light-on-surface">
                Pengaturan Intensitas Animasi Antarmuka
              </h2>
              <p className="text-xs text-light-on-surface-variant">
                Sesuaikan pengalaman motion RuangBareng untuk kenyamanan visual atau penghematan baterai perangkat.
              </p>
            </div>
            <div className="flex items-center gap-1.5 p-1 bg-light-surface-low rounded-xl border border-light-outline-variant shrink-0">
              {(
                [
                  { id: 'full', label: 'Penuh (60 FPS)' },
                  { id: 'reduced', label: 'Dikurangi' },
                  { id: 'minimal', label: 'Minimal' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setMotionMode(m.id);
                    showToast(`Mode animasi diatur ke: ${m.label}`);
                  }}
                  className={`px-3 py-1.5 rounded-lg font-label text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    motionMode === m.id
                      ? 'bg-light-primary text-white shadow-2xs'
                      : 'text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-entrance delay-1">
            {/* Left 7 Cols: Statistik & Heatmap 14 Hari */}
            <section className="lg:col-span-7 bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6 space-y-6">
              <div>
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-light-primary block">
                  KONSISTENSI AKADEMIK
                </span>
                <h2 className="font-headline font-bold text-lg text-light-on-surface">
                  Statistik Belajar &amp; Heatmap 14 Hari Terakhir
                </h2>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-light-surface border border-light-surface-high">
                  <span className="text-xs text-light-on-surface-variant block">
                    Total Fokus
                  </span>
                  <span className="font-display font-bold text-2xl text-light-on-surface">
                    {user.total_jam_belajar} Jam
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-light-surface border border-light-surface-high">
                  <span className="text-xs text-light-on-surface-variant block">
                    Feynman Teach-Back
                  </span>
                  <span className="font-display font-bold text-2xl text-light-primary">
                    {user.helpful_count} Sesi
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-light-surface border border-light-surface-high">
                  <span className="text-xs text-light-on-surface-variant block">
                    Mode Dominan
                  </span>
                  <span className="font-display font-bold text-2xl text-light-secondary capitalize">
                    {user.mode_terakhir}
                  </span>
                </div>
              </div>

              {/* 14-Day Consistency Heatmap */}
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-light-on-surface">
                    Heatmap Fokus 14 Hari (StudyLog)
                  </span>
                  <span className="font-mono text-[11px] text-light-on-surface-variant">
                    7 Apr – 20 Apr 2026
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {heatmapDays.map((d) => (
                    <div
                      key={d.label}
                      className="p-2.5 rounded-lg border text-center bg-light-surface text-light-on-surface-variant border-light-surface-high"
                    >
                      <span className="font-mono text-[11px] font-bold block">
                        {d.label}
                      </span>
                      <span className="text-[10px]">0j</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Right 5 Cols: Partner Belajar Favorit */}
            <section className="lg:col-span-5 bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6">
              <div className="mb-4">
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-light-primary block">
                  JARINGAN KOLABORASI
                </span>
                <h2 className="font-headline font-bold text-lg text-light-on-surface">
                  Partner Belajar Favorit ({favoritePartners.length})
                </h2>
              </div>

              {favoritePartners.length === 0 ? (
                <div className="p-6 rounded-xl bg-light-surface border border-dashed border-light-outline-variant text-center">
                  <p className="font-headline font-bold text-sm text-light-on-surface mb-1">
                    Belum Ada Partner Favorit
                  </p>
                  <p className="text-xs text-light-on-surface-variant leading-relaxed">
                    Klik ikon bintang ★ pada daftar peserta saat berada di ruang belajar untuk menyimpan teman belajar favoritmu di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {favoritePartners.map((partner) => (
                    <div
                      key={partner.id}
                      className="p-3.5 rounded-xl bg-light-surface border border-light-surface-high flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-light-primary-container text-light-on-primary-container font-headline font-bold text-xs flex items-center justify-center">
                          {partner.initials}
                        </div>
                        <div>
                          <p className="font-headline font-bold text-sm text-light-on-surface">
                            {partner.nama}
                          </p>
                          <p className="text-xs text-light-on-surface-variant">
                            {partner.prodiLabel} • {partner.matkulCocok}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          showToast(`Mengajak ${partner.nama} membuat sesi belajar baru!`);
                          navigate('/buat-sesi');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-light-primary text-white font-label font-semibold text-xs hover:bg-light-on-primary-container transition-colors cursor-pointer shrink-0"
                      >
                        Ajak Belajar
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    );
  };

  // ============================================================================
  // PAGE H: DETAIL SESI & RUANG BELAJAR (/sesi/:id)
  // ============================================================================
  const renderDetailSesiPage = () => {
    const syncState: RoomRealtimeState = roomState || {
      sessionId: activeSession.id,
      timerSeconds: 1500,
      timerRunning: false,
      pomodoroPhase: 'FOKUS (25M)',
      pairProgramming: {
        driver: `${user.nama} (Kamu)`,
        navigator: 'Menunggu Partner',
      },
      poll: {
        question:
          'Berapa kompleksitas waktu terburuk pencarian pada Binary Search Tree (BST) yang tidak seimbang (skewed)?',
        codeSnippet: 'Node search(Node root, int key)',
        options: ['A. O(log n)', 'B. O(n)', 'C. O(n log n)'],
        correctIndex: 1,
        votesByUser: {},
        revealed: false,
      },
      feynmanQueue: [],
      chatMessages: [],
    };

    const pollStats = calculatePollPercentages(
      syncState.poll.votesByUser,
      syncState.poll.options.length
    );

    const doneGoalCount = sessionGoals.filter((g) => g.isDone).length;

    const handleAddGoal = (e: React.FormEvent) => {
      e.preventDefault();
      if (!newGoalInput.trim()) return;
      setSessionGoals((prev) => [
        ...prev,
        {
          id: `g-${Date.now()}`,
          userId: user.uid,
          userName: `${user.nama} (Kamu)`,
          teksTarget: newGoalInput.trim(),
          isDone: false,
        },
      ]);
      setNewGoalInput('');
    };

    const handleToggleGoal = (goalId: string) => {
      setSessionGoals((prev) =>
        prev.map((g) => (g.id === goalId ? { ...g, isDone: !g.isDone } : g))
      );
    };

    const handleSendChat = (e: React.FormEvent) => {
      e.preventDefault();
      if (!chatInput.trim()) return;
      sendWsAction({
        type: 'CHAT_MESSAGE',
        userId: user.uid,
        userName: user.nama,
        userInitials: user.nama
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2),
        pesan: chatInput.trim(),
      });
      setChatInput('');
    };

    const handleEnqueueFeynman = (e: React.FormEvent) => {
      e.preventDefault();
      const topic = newFeynmanTopic.trim() || 'Invarian & Rotasi AVL Tree';
      sendWsAction({
        type: 'FEYNMAN_ENQUEUE',
        userName: `${user.nama} (Kamu)`,
        topik: topic,
      });
      setNewFeynmanTopic('');
      showToast('Kamu masuk ke antrean Feynman Teach-Back (5 menit)!');
    };

    const roomParticipants = (() => {
      const list: Array<{
        id: string;
        nama: string;
        initials: string;
        prodiLabel: string;
        isHost?: boolean;
        isSelf?: boolean;
      }> = [];

      const hostInitials = (activeSession.hostNama || 'MH')
        .split(' ')
        .map((n) => n[0])
        .join('')
        .slice(0, 2);

      if (activeSession.hostId === user.uid || activeSession.hostNama === user.nama) {
        list.push({
          id: user.uid,
          nama: `${user.nama} (Kamu)`,
          initials: hostInitials,
          prodiLabel: `Host • ${JURUSAN_MAP[user.prodi]} ${user.angkatan}`,
          isHost: true,
          isSelf: true,
        });
      } else {
        list.push({
          id: activeSession.hostId || 'host-sesi',
          nama: activeSession.hostNama,
          initials: hostInitials,
          prodiLabel: 'Host Sesi • Fasilkom UI',
          isHost: true,
        });
        list.push({
          id: user.uid,
          nama: `${user.nama} (Kamu)`,
          initials: user.nama
            .split(' ')
            .map((n) => n[0])
            .join('')
            .slice(0, 2),
          prodiLabel: `${JURUSAN_MAP[user.prodi]} ${user.angkatan}`,
          isSelf: true,
        });
      }
      return list;
    })();

    return (
      <div className="min-h-screen flex flex-col bg-light-surface">
        {renderNavbar()}

        <main className="max-w-[1280px] w-full mx-auto px-6 py-8 flex-1 space-y-6">
          {/* Breadcrumb */}
          <div className="flex items-center justify-between animate-entrance">
            <button
              type="button"
              onClick={() => navigate('/join-sesi')}
              className="inline-flex items-center gap-1.5 font-label text-xs font-semibold text-light-on-surface-variant hover:text-light-primary transition-colors cursor-pointer"
            >
              Kembali ke Daftar Sesi
            </button>
            <span className="font-mono text-xs text-semantic-on-success-container bg-semantic-success-container px-2.5 py-1 rounded-md font-semibold">
              ● Ruang Belajar Aktif
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Session Details, Timer, Goals, Poll & Feynman, AI Assistant (7 Cols) */}
            <div className="lg:col-span-7 space-y-5 animate-entrance delay-1">
              {/* Main Header Card */}
              <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-md font-label text-xs font-semibold ${
                        activeSession.mode === 'offline'
                          ? 'bg-light-secondary-container text-light-on-secondary-container'
                          : 'bg-light-primary-container text-light-on-primary-container'
                      }`}
                    >
                      {activeSession.mode === 'offline'
                        ? 'Mode Offline • Kampus Fasilkom'
                        : 'Mode Online • Google Meet'}
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-light-surface-low text-light-on-surface font-mono text-xs font-semibold">
                      {activeSession.courseKode}
                    </span>
                    <span className="px-2.5 py-1 rounded-md bg-light-primary-container text-light-on-primary-container font-label text-xs font-semibold">
                      Tag: {activeSession.tagAkademik}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-md bg-semantic-success-container text-semantic-on-success-container font-mono text-xs font-semibold">
                    {activeSession.pesertaCount}/{activeSession.kapasitasMax} Kursi Terisi
                  </span>
                </div>

                <h1 className="font-display font-bold text-2xl sm:text-3xl text-light-on-surface tracking-tight mb-3">
                  {activeSession.courseNama}
                </h1>
                <p className="font-body text-sm text-light-on-surface-variant leading-relaxed mb-6">
                  {activeSession.deskripsi}
                </p>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-light-surface border border-light-surface-high">
                  <div>
                    <span className="font-mono text-[11px] uppercase text-light-on-surface-variant block">
                      WAKTU &amp; TANGGAL
                    </span>
                    <span className="font-headline font-bold text-sm text-light-on-surface mt-0.5 block">
                      {activeSession.tanggal} • {activeSession.jamMulai} WIB
                    </span>
                    <span className="text-xs text-light-on-surface-variant">
                      Durasi {activeSession.durasiMenit} menit
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-[11px] uppercase text-light-on-surface-variant block">
                      LOKASI BELAJAR
                    </span>
                    <span className="font-headline font-bold text-sm text-light-on-surface mt-0.5 block">
                      {activeSession.lokasi}
                    </span>
                    <a
                      href={
                        activeSession.mode === 'online'
                          ? sanitizeOnlineMeetingUrl(activeSession.lokasi)
                          : buildOfflineSessionMapsUrl(activeSession)
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-light-primary font-semibold hover:underline"
                    >
                      {activeSession.mode === 'online'
                        ? 'Buka Ruang Virtual ↗'
                        : 'Buka Titik di Google Maps ↗'}
                    </a>
                  </div>
                  <div>
                    <span className="font-mono text-[11px] uppercase text-light-on-surface-variant block">
                      VIBES BELAJAR
                    </span>
                    <span className="font-headline font-bold text-sm text-light-on-surface mt-0.5 block">
                      {activeSession.vibes === 'lagu'
                        ? '🎵 Pakai lagu'
                        : activeSession.vibes === 'mute'
                        ? '🤫 Tenang, semua di-mute'
                        : '💬 Diskusi, boleh tanya dan ngobrol'}
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-[11px] uppercase text-light-on-surface-variant block">
                      HOST SESI
                    </span>
                    <span className="font-headline font-bold text-sm text-light-on-surface mt-0.5 block">
                      {activeSession.hostNama}
                    </span>
                    <span className="text-xs text-light-on-surface-variant">
                      Fasilkom UI Terverifikasi
                    </span>
                  </div>
                </div>

                {/* Interactive Offline Location Map & Direct Navigation Link */}
                {activeSession.mode === 'offline' && (
                  <div className="mt-4">
                    <OfflineSessionMiniMap
                      lokasi={activeSession.lokasi}
                      lokasiLat={activeSession.lokasiLat}
                      lokasiLng={activeSession.lokasiLng}
                      lokasiMapsUrl={activeSession.lokasiMapsUrl}
                    />
                  </div>
                )}

                {/* Action Strip: Google Calendar Confirmation Modal Trigger & ICS */}
                <div className="mt-5 pt-5 border-t border-light-surface-high flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCalendarConfirmSession(activeSession)}
                      className="px-3.5 py-2 rounded-xl bg-light-primary text-white font-label font-semibold text-xs hover:bg-light-on-primary-container transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <span>📅</span> Simpan ke Google Calendar
                    </button>
                    <a
                      href={generateGoogleCalendarUrl(activeSession)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-light-surface-low hover:bg-light-surface-high border border-light-outline-variant font-label font-semibold text-xs text-light-on-surface transition-colors"
                    >
                      Buka Template GCal ↗
                    </a>
                  </div>

                  {joinedSessionIds.includes(activeSession.id) && (
                    <button
                      type="button"
                      onClick={() => handleLeaveSession(activeSession.id)}
                      className="px-3.5 py-2 rounded-xl bg-light-secondary-container text-light-on-secondary-container font-label font-semibold text-xs cursor-pointer"
                    >
                      Keluar dari Sesi
                    </button>
                  )}
                </div>
              </div>

              {/* Shared Pomodoro Timer with Animated Circular SVG Progress Ring + Focus View Toggle (Section 22.5) */}
              <div
                className={`rounded-2xl p-6 shadow-xs transition-colors duration-300 ${
                  syncState.pomodoroPhase === 'FOKUS (25M)'
                    ? 'bg-light-primary text-white'
                    : 'bg-emerald-800 text-white'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 live-dot"></span>
                      <span className="font-mono text-xs uppercase tracking-wider text-light-primary-container">
                        POMODORO BERSAMA · SIKLUS {syncState.pomodoroPhase}
                      </span>
                    </div>
                    <h2 className="font-headline font-bold text-xl">
                      Timer Fokus Sinkron Satu Ruangan
                    </h2>
                    <p className="text-xs text-light-primary-container leading-relaxed max-w-md">
                      Dihitung secara server-authoritative. Istirahat 5 menit dan rotasi Driver/Navigator otomatis saat siklus 25 menit selesai.
                    </p>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => setIsFocusViewOpen(true)}
                        className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white font-label font-semibold text-xs transition-all cursor-pointer whitespace-nowrap"
                      >
                        Buka Mode Fokus Penuh (Focus View)
                      </button>
                    </div>
                  </div>

                  {/* Circular SVG Progress Ring + Timer Controls */}
                  <div className="flex items-center gap-5 self-center sm:self-auto">
                    {(() => {
                      const totalPhaseSeconds =
                        syncState.pomodoroPhase === 'FOKUS (25M)' ? 1500 : 300;
                      const progressRatio = Math.max(
                        0,
                        Math.min(1, syncState.timerSeconds / totalPhaseSeconds)
                      );
                      const radius = 46;
                      const circumference = 2 * Math.PI * radius;
                      const strokeDashoffset = circumference * (1 - progressRatio);
                      return (
                        <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
                          <svg
                            className="w-28 h-28 -rotate-90"
                            viewBox="0 0 108 108"
                            aria-hidden="true"
                          >
                            <circle
                              cx="54"
                              cy="54"
                              r={radius}
                              stroke="rgba(255,255,255,0.18)"
                              strokeWidth="7"
                              fill="none"
                            />
                            <circle
                              cx="54"
                              cy="54"
                              r={radius}
                              stroke="#FFFFFF"
                              strokeWidth="7"
                              strokeLinecap="round"
                              fill="none"
                              strokeDasharray={circumference}
                              strokeDashoffset={strokeDashoffset}
                              style={{
                                transition: 'stroke-dashoffset 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                              }}
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="font-mono font-bold text-xl tracking-tight tabular-nums">
                              {formatPomodoroTime(syncState.timerSeconds)}
                            </span>
                            <span className="font-mono text-[10px] text-light-primary-container">
                              {syncState.timerRunning ? 'BERJALAN' : 'JEDA'}
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => sendWsAction({ type: 'POMODORO_TOGGLE' })}
                        className="px-4 py-2.5 rounded-xl bg-white text-light-primary font-label font-bold text-xs hover:bg-light-primary-container transition-colors cursor-pointer btn-magnetic"
                      >
                        {syncState.timerRunning ? 'Jeda' : 'Mulai'}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendWsAction({ type: 'POMODORO_RESET' })}
                        className="px-4 py-1.5 rounded-xl bg-white/15 text-white font-label font-semibold text-xs hover:bg-white/25 transition-colors cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                </div>

                {/* Pair Programming Role Switcher Strip */}
                <div className="mt-4 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-xs bg-white/15 font-mono text-[11px] font-semibold">
                      MODE TP / PRAKTIKUM
                    </span>
                    <span className="text-xs font-medium text-light-primary-container">
                      Rotasi Peran Pair Programming otomatis tiap siklus Pomodoro:
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-md bg-white text-light-primary font-mono text-xs font-bold">
                      ⌨️ Driver: {syncState.pairProgramming.driver}
                    </span>
                    <button
                      type="button"
                      onClick={() => sendWsAction({ type: 'PAIR_SWAP' })}
                      className="px-2.5 py-1 rounded-md bg-white/20 hover:bg-white/30 text-white font-mono text-xs font-bold cursor-pointer"
                      title="Tukar Peran Driver dan Navigator"
                    >
                      ⇄ Tukar
                    </button>
                    <span className="px-2.5 py-1 rounded-md bg-white/15 text-white font-mono text-xs font-semibold">
                      🧭 Navigator: {syncState.pairProgramming.navigator}
                    </span>
                  </div>
                </div>
              </div>

              {/* Focus View Immersive Modal (Section 22.5) */}
              {isFocusViewOpen && (
                <div
                  className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-md text-white flex flex-col items-center justify-center p-6 animate-page-transition"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Mode Fokus Penuh Pomodoro"
                >
                  <div className="max-w-xl w-full text-center space-y-6">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 font-mono text-xs text-light-primary-container">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 live-dot"></span>
                      <span>
                        {activeSession.pesertaCount} Partner Sedang Fokus Bersama · {activeSession.courseNama}
                      </span>
                    </div>

                    {/* Giant Circular SVG Timer */}
                    {(() => {
                      const totalPhaseSeconds =
                        syncState.pomodoroPhase === 'FOKUS (25M)' ? 1500 : 300;
                      const progressRatio = Math.max(
                        0,
                        Math.min(1, syncState.timerSeconds / totalPhaseSeconds)
                      );
                      const radius = 96;
                      const circumference = 2 * Math.PI * radius;
                      const strokeDashoffset = circumference * (1 - progressRatio);
                      return (
                        <div className="relative w-60 h-60 mx-auto flex items-center justify-center">
                          <svg
                            className="w-60 h-60 -rotate-90"
                            viewBox="0 0 220 220"
                            aria-hidden="true"
                          >
                            <circle
                              cx="110"
                              cy="110"
                              r={radius}
                              stroke="rgba(255,255,255,0.12)"
                              strokeWidth="10"
                              fill="none"
                            />
                            <circle
                              cx="110"
                              cy="110"
                              r={radius}
                              stroke={
                                syncState.pomodoroPhase === 'FOKUS (25M)'
                                  ? '#38BDF8'
                                  : '#34D399'
                              }
                              strokeWidth="10"
                              strokeLinecap="round"
                              fill="none"
                              strokeDasharray={circumference}
                              strokeDashoffset={strokeDashoffset}
                              style={{
                                transition: 'stroke-dashoffset 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                              }}
                            />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                            <span className="font-mono text-xs uppercase tracking-widest text-slate-300 mb-1">
                              {syncState.pomodoroPhase}
                            </span>
                            <span className="font-mono font-bold text-5xl tracking-tight tabular-nums">
                              {formatPomodoroTime(syncState.timerSeconds)}
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Active Study Goal Preview */}
                    <div className="p-4 rounded-2xl bg-white/8 border border-white/15 max-w-md mx-auto">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-slate-300 mb-1">
                        TARGET BELAJAR SESI INI ({doneGoalCount}/{sessionGoals.length} SELESAI)
                      </div>
                      <p className="font-body text-sm text-white">
                        {sessionGoals.find((g) => !g.isDone)?.teksTarget ||
                          `Fokus menyelesaikan materi ${activeSession.courseNama}`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => sendWsAction({ type: 'POMODORO_TOGGLE' })}
                        className="px-6 py-3 rounded-xl bg-white text-light-primary font-label font-bold text-sm cursor-pointer btn-magnetic"
                      >
                        {syncState.timerRunning ? 'Jeda Timer' : 'Mulai Fokus'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsFocusViewOpen(false)}
                        className="px-6 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-label font-semibold text-sm cursor-pointer"
                      >
                        Keluar dari Focus View
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Micro-Goals Check-in */}
              <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="font-headline font-bold text-base text-light-on-surface">
                      Target Sesi Ini (Goal Check-in)
                    </h2>
                    <p className="text-xs text-light-on-surface-variant">
                      Tulis 1 target spesifik yang ingin kamu selesaikan sebelum sesi berakhir.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-light-primary">
                    {doneGoalCount}/{sessionGoals.length} Selesai
                  </span>
                </div>

                {sessionGoals.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-light-surface border border-dashed border-light-outline-variant text-center mb-4">
                    <p className="text-xs text-light-on-surface-variant">
                      Belum ada target belajar yang ditulis di sesi ini. Tambahkan target pertamamu di bawah!
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 mb-4">
                    {sessionGoals.map((goal) => (
                      <label
                        key={goal.id}
                        onClick={() => handleToggleGoal(goal.id)}
                        className="flex items-center justify-between p-3 rounded-xl bg-light-surface border border-light-surface-high cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={goal.isDone}
                            onChange={() => {}}
                            className="w-4 h-4 accent-light-primary rounded-xs"
                          />
                          <span
                            className={`text-xs font-medium ${
                              goal.isDone
                                ? 'line-through text-light-on-surface-variant'
                                : 'text-light-on-surface'
                            }`}
                          >
                            {goal.teksTarget}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-light-on-surface-variant">
                          {goal.userName}
                        </span>
                      </label>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddGoal} className="flex gap-2">
                  <input
                    type="text"
                    value={newGoalInput}
                    onChange={(e) => setNewGoalInput(e.target.value)}
                    placeholder="Tambah target belajar kamu di sesi ini..."
                    className="flex-1 px-3 py-2 rounded-lg bg-light-surface border border-light-outline-variant text-xs focus:outline-hidden focus:border-light-primary"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg bg-light-primary-container text-light-on-primary-container font-label font-semibold text-xs hover:bg-light-primary hover:text-white transition-colors cursor-pointer"
                  >
                    + Tambah
                  </button>
                </form>
              </div>

              {/* Active Learning Widget: Concept Poll (Peer Instruction) & Feynman Queue */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Concept Poll */}
                <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-light-primary">
                        PEER INSTRUCTION • CONCEPT POLL
                      </span>
                      <span className="px-2 py-0.5 rounded-xs bg-light-primary-container text-light-on-primary-container font-mono text-[11px] font-semibold">
                        {pollStats.totalVotes} Suara
                      </span>
                    </div>
                    <h3 className="font-headline font-bold text-sm text-light-on-surface mb-2">
                      {syncState.poll.question}
                    </h3>
                    {syncState.poll.codeSnippet && (
                      <code className="block font-mono text-xs bg-light-surface p-2 rounded-lg border border-light-surface-high text-light-on-surface mb-3">
                        {syncState.poll.codeSnippet}
                      </code>
                    )}

                    <div className="space-y-2 mb-3">
                      {syncState.poll.options.map((opt, idx) => {
                        const pct = pollStats.percentages[idx] || 0;
                        const myChoice = syncState.poll.votesByUser[user.uid];
                        const isSelected = myChoice === idx;
                        const isCorrect =
                          syncState.poll.revealed &&
                          idx === syncState.poll.correctIndex;

                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              sendWsAction({
                                type: 'POLL_VOTE',
                                userId: user.uid,
                                optionIndex: idx,
                              })
                            }
                            className={`w-full p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                              isCorrect
                                ? 'bg-semantic-success-container border-semantic-success'
                                : isSelected
                                ? 'bg-light-primary-container/50 border-2 border-light-primary'
                                : 'bg-light-surface border-light-surface-high hover:border-light-primary'
                            }`}
                          >
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-mono font-semibold text-light-on-surface">
                                {opt} {isCorrect ? '✓ (Benar)' : ''}
                              </span>
                              <span className="font-mono font-bold text-light-primary">
                                {pct}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-light-surface-high overflow-hidden">
                              <div
                                className="h-full bg-light-primary transition-all"
                                style={{ width: `${pct}%` }}
                              ></div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendWsAction({ type: 'POLL_REVEAL' })}
                    className="w-full py-1.5 rounded-lg bg-light-surface-low hover:bg-light-surface-high text-xs font-label font-semibold text-light-on-surface transition-colors cursor-pointer"
                  >
                    {syncState.poll.revealed
                      ? 'Sembunyikan Kunci Jawaban'
                      : 'Tampilkan Kunci Jawaban & Diskusikan'}
                  </button>
                </div>

                {/* Feynman Teach-Back Queue */}
                <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-light-secondary">
                        ACTIVE RECALL • FEYNMAN QUEUE
                      </span>
                      <span className="px-2 py-0.5 rounded-xs bg-light-secondary-container text-light-on-secondary-container font-mono text-[11px] font-semibold">
                        5m / Giliran
                      </span>
                    </div>
                    <h3 className="font-headline font-bold text-sm text-light-on-surface mb-1">
                      Antrean &ldquo;Giliranku Menjelaskan&rdquo;
                    </h3>
                    <p className="text-xs text-light-on-surface-variant mb-3">
                      Uji pemahamanmu dengan menjelaskan 1 sub-topik ke teman selama 5 menit tanpa melihat catatan.
                    </p>

                    {syncState.feynmanQueue.length === 0 ? (
                      <div className="p-3 rounded-lg bg-light-surface border border-dashed border-light-outline-variant text-center mb-3">
                        <p className="text-xs text-light-on-surface-variant">
                          Antrean masih kosong. Ambil giliran menjelaskan sub-topik di bawah!
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2 mb-3">
                        {syncState.feynmanQueue.map((fq, idx) => (
                          <div
                            key={fq.id}
                            className={`p-2.5 rounded-lg border flex items-center justify-between ${
                              fq.status === 'menjelaskan'
                                ? 'bg-light-surface border-light-surface-high'
                                : 'bg-light-surface-low/60 border-light-surface-high'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-5 h-5 rounded-full font-mono text-[11px] flex items-center justify-center font-bold ${
                                  fq.status === 'menjelaskan'
                                    ? 'bg-light-primary text-white'
                                    : 'bg-light-surface-high text-light-on-surface'
                                }`}
                              >
                                {idx + 1}
                              </span>
                              <div>
                                <span className="text-xs font-semibold text-light-on-surface block">
                                  {fq.userName}
                                </span>
                                <span className="text-[11px] text-light-on-surface-variant">
                                  Topik: {fq.topik}
                                </span>
                              </div>
                            </div>
                            <span
                              className={`font-mono text-[11px] font-semibold ${
                                fq.status === 'menjelaskan'
                                  ? 'text-semantic-on-success-container'
                                  : 'text-light-on-surface-variant'
                              }`}
                            >
                              {fq.status === 'menjelaskan'
                                ? 'Sedang Menjelaskan'
                                : fq.status === 'selesai'
                                ? 'Selesai ✓'
                                : 'Menunggu'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <form onSubmit={handleEnqueueFeynman} className="flex gap-1.5">
                      <input
                        type="text"
                        value={newFeynmanTopic}
                        onChange={(e) => setNewFeynmanTopic(e.target.value)}
                        placeholder="Topik penjelasan 5 menit..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-light-surface border border-light-outline-variant text-xs"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-light-secondary-container text-light-on-secondary-container hover:bg-light-secondary hover:text-white text-xs font-label font-semibold transition-colors cursor-pointer shrink-0"
                      >
                        + Ambil Giliran
                      </button>
                    </form>
                    <button
                      type="button"
                      onClick={() => sendWsAction({ type: 'FEYNMAN_ADVANCE' })}
                      className="w-full py-1.5 rounded-lg bg-light-surface-low hover:bg-light-surface-high text-[11px] font-semibold text-light-on-surface-variant cursor-pointer"
                    >
                      Lanjut ke Giliran Berikutnya
                    </button>
                  </div>
                </div>
              </div>

              {/* Gemini AI Collaborative Study Assistant */}
              <GeminiStudyAssistant
                courseKode={activeSession.courseKode}
                courseNama={activeSession.courseNama}
                onApplyGeneratedPoll={(pollData) => {
                  sendWsAction({
                    type: 'POLL_UPDATE',
                    ...pollData,
                  });
                  showToast('Soal Concept Poll baru diterapkan ke seluruh peserta ruangan!');
                }}
              />

              {/* Participant List Card with Star Favorite Partner */}
              <div className="bg-light-surface-lowest border border-light-outline-variant rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-headline font-bold text-base text-light-on-surface">
                    Peserta Sesi ({activeSession.pesertaCount} dari{' '}
                    {activeSession.kapasitasMax})
                  </h2>
                  <span className="text-xs text-light-on-surface-variant">
                    Klik ⭐ untuk simpan sebagai Partner Favorit
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {roomParticipants.map((p) => {
                    const isFav = favoritePartners.some((fp) => fp.id === p.id);
                    return (
                      <div
                        key={p.id}
                        className="p-3 rounded-xl bg-light-surface border border-light-surface-high flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full font-headline font-bold text-xs flex items-center justify-center ${
                              p.isHost
                                ? 'bg-light-primary text-white'
                                : 'bg-light-primary-container text-light-on-primary-container'
                            }`}
                          >
                            {p.initials}
                          </div>
                          <div>
                            <p className="font-label font-semibold text-xs text-light-on-surface">
                              {p.nama}
                            </p>
                            <p className="font-mono text-[11px] text-light-on-surface-variant">
                              {p.prodiLabel}
                            </p>
                          </div>
                        </div>

                        {!p.isSelf && (
                          <button
                            type="button"
                            onClick={() => handleToggleFavoritePartner(p)}
                            className={`text-base transition-colors cursor-pointer ${
                              isFav
                                ? 'text-amber-500'
                                : 'text-slate-300 hover:text-amber-500'
                            }`}
                            title="Simpan Partner Favorit"
                          >
                            ★
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Live Coordination Chat Room (5 Cols) */}
            <aside className="lg:col-span-5 bg-light-surface-lowest border border-light-outline-variant rounded-2xl flex flex-col h-[640px] sticky top-24 animate-entrance delay-2 overflow-hidden">
              <div className="p-4 border-b border-light-surface-high flex items-center justify-between">
                <div>
                  <h2 className="font-headline font-bold text-base text-light-on-surface">
                    Chat Koordinasi Sesi
                  </h2>
                  <p className="text-xs text-light-on-surface-variant">
                    Diskusi posisi meja, berbagi soal latihan, atau link catatan.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-semantic-success-container text-semantic-on-success-container font-mono text-[11px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-semantic-success"></span>
                  {activeSession.pesertaCount} Online
                </span>
              </div>

              <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-light-surface/60">
                {syncState.chatMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6">
                    <div className="w-10 h-10 rounded-full bg-light-primary-container/60 text-light-primary flex items-center justify-center text-lg mb-2.5">
                      💬
                    </div>
                    <p className="font-headline font-bold text-sm text-light-on-surface mb-1">
                      Belum Ada Pesan Diskusi
                    </p>
                    <p className="text-xs text-light-on-surface-variant leading-relaxed">
                      Mulai percakapan dengan mengirim pesan di bawah untuk koordinasi posisi meja, pembagian soal, atau tautan materi belajar.
                    </p>
                  </div>
                ) : (
                  syncState.chatMessages.map((msg) => {
                    const isMe = msg.userId === user.uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-start gap-2.5 ${
                          isMe ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-full font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5 ${
                            isMe
                              ? 'bg-light-primary-container text-light-on-primary-container'
                              : 'bg-light-primary text-white'
                          }`}
                        >
                          {msg.userInitials}
                        </div>
                        <div
                          className={`max-w-[82%] flex flex-col ${
                            isMe ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div className="flex items-baseline gap-2 mb-1">
                            <span className="font-label font-semibold text-xs text-light-on-surface">
                              {isMe ? 'Kamu' : msg.userName}
                            </span>
                            <span className="font-mono text-[10px] text-light-on-surface-variant">
                              {msg.waktu}
                            </span>
                          </div>
                          <div
                            className={`p-3 rounded-xl text-xs leading-relaxed shadow-2xs ${
                              isMe
                                ? 'bg-light-primary text-white rounded-tr-xs'
                                : 'bg-white border border-light-outline-variant text-light-on-surface rounded-tl-xs'
                            }`}
                          >
                            {msg.pesan}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSendChat}
                className="p-3.5 bg-light-surface-lowest border-t border-light-surface-high flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ketik pesan koordinasi untuk teman sesi..."
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-light-surface border border-light-outline-variant text-xs text-light-on-surface focus:outline-hidden focus:border-light-primary"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white font-label font-semibold text-xs transition-colors cursor-pointer shrink-0"
                >
                  Kirim
                </button>
              </form>
            </aside>
          </div>
        </main>
      </div>
    );
  };

  return (
    <div
      data-motion={motionMode}
      className="min-h-screen font-body text-light-on-surface bg-light-surface"
    >
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md bg-light-primary text-white px-4 py-3 rounded-xl shadow-lg border border-white/15 flex items-center justify-between gap-3 animate-entrance">
          <span className="text-xs font-semibold">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-xs font-mono opacity-80 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Mandatory Google Workspace Calendar Confirmation Modal */}
      {calendarConfirmSession && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-confirm-modal-title"
        >
          <div className="bg-white border border-light-outline-variant rounded-2xl max-w-md w-full p-6 shadow-xl animate-modal-spring">
            <span className="font-mono text-xs font-semibold text-light-primary uppercase block mb-1">
              KONFIRMASI GOOGLE CALENDAR
            </span>
            <h3
              id="calendar-confirm-modal-title"
              className="font-headline font-bold text-lg text-light-on-surface mb-2"
            >
              Tambahkan Jadwal Sesi ke Kalender?
            </h3>
            <p className="text-xs text-light-on-surface-variant leading-relaxed mb-4">
              Kamu akan menyimpan jadwal sesi{' '}
              <strong className="text-light-on-surface">
                {calendarConfirmSession.courseNama} ({calendarConfirmSession.courseKode})
              </strong>{' '}
              pada tanggal{' '}
              <strong className="text-light-on-surface">
                {calendarConfirmSession.tanggal} pukul {calendarConfirmSession.jamMulai} WIB
              </strong>{' '}
              di lokasi{' '}
              <strong className="text-light-on-surface">
                {calendarConfirmSession.lokasi}
              </strong>{' '}
              ke Google Calendar kamu.
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCalendarConfirmSession(null)}
                className="px-4 py-2 rounded-xl bg-light-surface-low hover:bg-light-surface-high text-xs font-semibold text-light-on-surface cursor-pointer"
              >
                Batal
              </button>
              <a
                href={`/api/sessions/${calendarConfirmSession.id}/ics`}
                onClick={() => {
                  showToast('File kalender (.ics) berhasil diunduh!');
                  setCalendarConfirmSession(null);
                }}
                className="px-4 py-2 rounded-xl bg-light-surface-low hover:bg-light-surface-high border border-light-outline-variant text-xs font-semibold text-light-on-surface cursor-pointer"
              >
                Unduh File .ics
              </a>
              <button
                type="button"
                disabled={calendarSyncing}
                onClick={handleConfirmSaveToGoogleCalendar}
                className="px-4 py-2 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white text-xs font-semibold cursor-pointer"
              >
                {calendarSyncing ? 'Menyimpan...' : 'Ya, Simpan ke Google Calendar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Onboarding & Edit Profile Modal (Nama, Jurusan, Angkatan) */}
      <OnboardingProfileModal
        isOpen={isOnboardingModalOpen}
        isFirstTimeOnboarding={isFirstTimeOnboarding}
        userEmail={user.email}
        initialValues={{
          nama: user.nama,
          prodi: user.prodi,
          angkatan: user.angkatan,
          mode_terakhir: user.mode_terakhir,
        }}
        onSave={handleSaveProfileOnboarding}
        onClose={() => setIsOnboardingModalOpen(false)}
      />

      {/* Python FastAPI Architecture Modal */}
      <PythonBackendModal
        isOpen={isPythonModalOpen}
        onClose={() => setIsPythonModalOpen(false)}
      />

      {/* Route Switcher with Smooth Page Transitions */}
      <div key={route} className="animate-page-transition">
        {route === '/login' && renderLoginPage()}
        {route === '/pilih-mode' && renderPilihModePage()}
        {route === '/dashboard' && renderDashboardPage()}
        {route === '/kurikulum' && (
          <div className="min-h-screen flex flex-col bg-light-surface">
            {renderNavbar()}
            <CurriculumExplorerPage
              onOpenPythonInspector={() => setIsPythonModalOpen(true)}
              onCreateSessionForCourse={(courseName, programId) => {
                const jurusanCode: JurusanCode =
                  programId === 'KA' ? 'AI' : programId;
                setFormJurusanFilter(jurusanCode);
                setFormCourseSearch(courseName);
                const matched = FASILKOM_COURSES.find(
                  (c) => c.nama === courseName && c.jurusan === jurusanCode
                );
                if (matched) {
                  setFormSelectedCourseKode(matched.kode);
                }
                navigate('/buat-sesi');
                showToast(
                  `Mata kuliah "${courseName}" dipilih untuk sesi belajar baru.`
                );
              }}
            />
          </div>
        )}
        {route === '/buat-sesi' && renderBuatSesiPage()}
        {route === '/join-sesi' && renderJoinSesiPage()}
        {route === '/sesi-saya' && renderSesiSayaPage()}
        {route === '/profil' && renderProfilPage()}
        {route.startsWith('/sesi/') && renderDetailSesiPage()}
      </div>
    </div>
  );
}
