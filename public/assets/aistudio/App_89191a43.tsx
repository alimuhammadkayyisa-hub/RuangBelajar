import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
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
  buildOfflineSessionMapsUrl,
  calculateCampusSpotStatus,
  calculateCourseHoursBreakdown,
  detectSpacedReviewCandidates,
  evaluateCurriculumCreateSessionAccess,
  filterFasilkomCourses,
  formatSsoErrorMessage,
  generateGoogleCalendarUrl,
  getTodayWibDateString,
  resolveSpotCoordinates,
  sanitizeOnlineMeetingUrl,
  type AcademicTag,
  type SessionMode,
  type SessionVibe,
  type StudyLogRecord,
  type StudySessionRecord,
} from './utils/studyLogic';
import {
  auth,
  createGoogleCalendarEventDirect,
  exchangeUiSsoHandoffCode,
  fetchActiveServerSession,
  getCachedGoogleAccessToken,
  getLocalOnboardedProfile,
  requestGoogleCalendarToken,
  saveLocalOnboardedProfile,
  saveStudySessionToFirestore,
  signInWithSecondaryGoogleOAuth,
  updateUserProfileInFirestore,
} from './lib/firebase';
import { AppShell } from './components/AppShell';
import { MakaraBadge, RuangBarengBrand } from './components/BrandMark';
import { BuatSesiPage } from './components/BuatSesiPage';
import { CurriculumExplorerPage } from './components/CurriculumExplorerPage';
import { DashboardPage } from './components/DashboardPage';
import { DetailSesiPage } from './components/DetailSesiPage';
import { JoinSesiPage } from './components/JoinSesiPage';
import { LoginPage } from './components/LoginPage';
import {
  OnboardingProfileModal,
  type ProfileFormValues,
} from './components/OnboardingProfileModal';
import { PilihModePage } from './components/PilihModePage';
import { ProfilPage } from './components/ProfilPage';
import { SesiSayaPage } from './components/SesiSayaPage';
import { AiTutorPage } from './components/AiTutorPage';
import { AiAdminMonitoringPage } from './components/AiAdminMonitoringPage';
import {
  getUserInitials,
  type AppNotification,
  type FavoritePartnerItem,
  type GoalItem,
  type RoomRealtimeState,
  type RoutePath,
  type UserAccount,
} from './components/types';

const INITIAL_STUDY_LOGS: StudyLogRecord[] = [];
const INITIAL_FAVORITE_PARTNERS: FavoritePartnerItem[] = [];

export default function App() {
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
      p === '/ai-tutor' ||
      p === '/admin-ai' ||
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
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      try {
        window.sessionStorage.setItem('ruangbareng_autostart_active', '1');
      } catch {
        // Ignore storage error
      }
      return true;
    }
    try {
      if (window.sessionStorage.getItem('ruangbareng_autostart_active') === '1') {
        return true;
      }
      const cached = window.sessionStorage.getItem('ruangbareng_session_user');
      if (cached) {
        const parsed = JSON.parse(cached) as Partial<UserAccount>;
        if (parsed.uid && parsed.uid !== 'mahasiswa-ui') return true;
      }
    } catch {
      // Ignore storage read errors
    }
    return false;
  });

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
            photoUrl: typeof parsed.photoUrl === 'string' ? parsed.photoUrl : undefined,
            onboarded: Boolean(parsed.onboarded),
          };
        }
      }
      const localOnboarded = getLocalOnboardedProfile(defaultUser.uid, defaultUser.email);
      if (localOnboarded) {
        return {
          ...defaultUser,
          uid: localOnboarded.uid || defaultUser.uid,
          nama: localOnboarded.nama || defaultUser.nama,
          email: localOnboarded.email || defaultUser.email,
          prodi: localOnboarded.prodi,
          angkatan: localOnboarded.angkatan,
          mode_terakhir: localOnboarded.mode_terakhir,
          photoUrl: localOnboarded.photoUrl,
          onboarded: true,
        };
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
          photoUrl: user.photoUrl,
          onboarded: user.onboarded,
        })
      );
    } catch {
      // Ignore storage quota or private mode error
    }
  }, [
    user.uid,
    user.nama,
    user.email,
    user.prodi,
    user.angkatan,
    user.mode_terakhir,
    user.photoUrl,
    user.onboarded,
  ]);

  // Global App State
  const [sessions, setSessions] = useState<StudySessionRecord[]>([]);
  const [joinedSessionIds, setJoinedSessionIds] = useState<string[]>([]);
  const [myCreatedSessionIds, setMyCreatedSessionIds] = useState<string[]>([]);
  const [studyLogs] = useState<StudyLogRecord[]>(INITIAL_STUDY_LOGS);
  const [favoritePartners, setFavoritePartners] = useState<FavoritePartnerItem[]>(
    INITIAL_FAVORITE_PARTNERS
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Onboarding & Edit Profile Modal State
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('onboarding') === '1';
  });
  const [isFirstTimeOnboarding, setIsFirstTimeOnboarding] = useState<boolean>(true);

  // Motion Preference State
  const [motionMode, setMotionMode] = useState<'full' | 'reduced' | 'minimal'>('full');

  // Pomodoro Focus View State
  const [isFocusViewOpen, setIsFocusViewOpen] = useState<boolean>(false);

  // Notification Center State
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isNotifOpen, setIsNotifOpen] = useState<boolean>(false);

  // Google Calendar Confirmation Modal State
  const [calendarConfirmSession, setCalendarConfirmSession] =
    useState<StudySessionRecord | null>(null);
  const [calendarSyncing, setCalendarSyncing] = useState(false);

  // Login Screen & Curriculum Auth-Guard Notification State
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authBlockNotification, setAuthBlockNotification] = useState<string | null>(null);

  // Buat Sesi Form State
  const [formMode, setFormMode] = useState<SessionMode>('offline');
  const [formJurusanFilter, setFormJurusanFilter] = useState<'ALL' | JurusanCode>('ALL');
  const [formCourseSearch, setFormCourseSearch] = useState('');
  const [formSelectedCourseKode, setFormSelectedCourseKode] = useState('CSGE602040');
  const [formTanggal, setFormTanggal] = useState(() => getTodayWibDateString());
  const [formJamMulai, setFormJamMulai] = useState('14:00');
  const [formKapasitas, setFormKapasitas] = useState(5);
  const [formDurasi, setFormDurasi] = useState(90);
  const [formLokasiGedung, setFormLokasiGedung] = useState('Gedung Baru Fasilkom UI');
  const [formLokasiLat, setFormLokasiLat] = useState<number>(-6.370312086661003);
  const [formLokasiLng, setFormLokasiLng] = useState<number>(106.82706152254565);
  const [formLokasiMapsUrl, setFormLokasiMapsUrl] = useState<string>(
    'https://www.google.com/maps/search/?api=1&query=-6.370312,106.827062'
  );
  const [formMeetUrl, setFormMeetUrl] = useState('');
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
  const [selectedCampusSpotId, setSelectedCampusSpotId] = useState<string | null>(null);

  // Detail Sesi / Ruang Belajar State
  const [roomState, setRoomState] = useState<RoomRealtimeState | null>(null);
  const [sessionGoals, setSessionGoals] = useState<GoalItem[]>([]);
  const [newGoalInput, setNewGoalInput] = useState('');
  const [newFeynmanTopic, setNewFeynmanTopic] = useState('');
  const [chatInput, setChatInput] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  // Handle UI SSO CAS callback handoff (?sso_handoff=...) or sanitized errors (?sso_error=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const handoffCode = params.get('sso_handoff');
    const ssoError = params.get('sso_error');

    if (ssoError) {
      window.history.replaceState({}, '', '/login');
      setLoginError(formatSsoErrorMessage(ssoError));
      return;
    }

    if (handoffCode) {
      window.history.replaceState({}, '', '/login');
      setLoginError(null);
      setIsLoggingIn(true);
      exchangeUiSsoHandoffCode(handoffCode)
        .then((verifiedSession) => {
          setIsAuthenticated(true);
          setUser((prev) => ({
            ...prev,
            uid: verifiedSession.uid,
            email: verifiedSession.email || prev.email,
            nama: verifiedSession.nama,
            prodi: verifiedSession.prodi,
            angkatan: verifiedSession.angkatan,
          }));
          showToast(
            `Selamat datang di RuangBareng melalui SSO Universitas Indonesia (${verifiedSession.casUsername || verifiedSession.nama})!`
          );
          setIsFirstTimeOnboarding(true);
          setIsOnboardingModalOpen(true);
        })
        .catch((err: unknown) => {
          setLoginError(
            err instanceof Error
              ? err.message
              : 'Autentikasi SSO Universitas Indonesia gagal diverifikasi.'
          );
        })
        .finally(() => {
          setIsLoggingIn(false);
        });
    }
  }, []);

  // Redirect unauthenticated direct access to protected workspace routes back to /login
  useEffect(() => {
    if (!isAuthenticated && route !== '/login' && route !== '/kurikulum') {
      const msg = 'Anda harus login terlebih dahulu untuk mengakses halaman tersebut.';
      setLoginError(msg);
      setToastMessage(msg);
      window.history.replaceState({}, '', '/login');
      setRoute('/login');
    }
  }, [isAuthenticated, route]);

  // Restore active verified Google session from server cookie if present
  useEffect(() => {
    fetchActiveServerSession().then((activeSess) => {
      if (activeSess) {
        setIsAuthenticated(true);
        setUser((prev) => ({
          ...prev,
          uid: activeSess.uid,
          nama: activeSess.nama,
          email: activeSess.email || prev.email,
          prodi: activeSess.prodi,
          angkatan: activeSess.angkatan,
          mode_terakhir: activeSess.mode_terakhir || prev.mode_terakhir,
          photoUrl: activeSess.photoUrl || prev.photoUrl,
          onboarded: Boolean(activeSess.onboarded || prev.onboarded),
        }));
      }
    });
  }, []);

  // Sync Google Firebase Auth state changes for @ui.ac.id accounts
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
        setIsAuthenticated(true);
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
    if (!isAuthenticated && nextRoute !== '/login' && nextRoute !== '/kurikulum') {
      const msg = 'Anda harus login terlebih dahulu untuk mengakses fitur ini.';
      setAuthBlockNotification(msg);
      showToast(msg);
      return;
    }
    setIsNotifOpen(false);
    setAuthBlockNotification(null);
    window.history.pushState({}, '', nextRoute);
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'auto' });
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

  // Computed metrics
  const spotStatuses = useMemo(
    () => calculateCampusSpotStatus(sessions),
    [sessions]
  );

  const courseBreakdown = useMemo(
    () => calculateCourseHoursBreakdown(studyLogs),
    [studyLogs]
  );

  const spacedReviews = useMemo(
    () => detectSpacedReviewCandidates(studyLogs, getTodayWibDateString()),
    [studyLogs]
  );

  const filteredFormCourses = useMemo(
    () => filterFasilkomCourses(formJurusanFilter, formCourseSearch),
    [formJurusanFilter, formCourseSearch]
  );

  const activeSession: StudySessionRecord | null = useMemo(() => {
    if (!activeSessionId) return null;
    return sessions.find((s) => s.id === activeSessionId) || null;
  }, [activeSessionId, sessions]);

  const createdSessions = useMemo(
    () =>
      sessions.filter(
        (s) => myCreatedSessionIds.includes(s.id) || s.hostId === user.uid
      ),
    [sessions, myCreatedSessionIds, user.uid]
  );

  const joinedSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          joinedSessionIds.includes(s.id) &&
          !myCreatedSessionIds.includes(s.id) &&
          s.hostId !== user.uid
      ),
    [sessions, joinedSessionIds, myCreatedSessionIds, user.uid]
  );

  const mySessionsCount = createdSessions.length + joinedSessions.length;

  const sendWsAction = async (payload: Record<string, unknown>) => {
    const targetId = activeSessionId || activeSession?.id;
    if (!targetId) return;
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

  const handleGoogleOAuthPopupLogin = async () => {
    setLoginError(null);
    setIsLoggingIn(true);
    try {
      const verifiedSession = await signInWithSecondaryGoogleOAuth();
      setIsAuthenticated(true);
      setUser((prev) => ({
        ...prev,
        uid: verifiedSession.uid,
        email: verifiedSession.email || prev.email,
        nama: verifiedSession.nama,
        prodi: verifiedSession.prodi,
        angkatan: verifiedSession.angkatan,
        mode_terakhir: verifiedSession.mode_terakhir || prev.mode_terakhir,
        photoUrl: verifiedSession.photoUrl || prev.photoUrl,
        onboarded: Boolean(verifiedSession.onboarded),
      }));

      if (verifiedSession.onboarded) {
        setIsFirstTimeOnboarding(false);
        setIsOnboardingModalOpen(false);
        showToast(
          `Selamat datang kembali, ${verifiedSession.nama} (${JURUSAN_MAP[verifiedSession.prodi]} '${String(
            verifiedSession.angkatan
          ).slice(-2)})!`
        );
        navigate('/dashboard');
      } else {
        showToast(
          `Selamat datang di RuangBareng (${verifiedSession.email}). Silakan lengkapi profil akademikmu satu kali!`
        );
        setIsFirstTimeOnboarding(true);
        setIsOnboardingModalOpen(true);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal masuk dengan akun Google. Pastikan kamu menggunakan akun resmi @ui.ac.id.';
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
        body: JSON.stringify({
          uid: user.uid,
          email: user.email,
          ...values,
        }),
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

    saveLocalOnboardedProfile({
      uid: user.uid,
      email: user.email,
      nama: values.nama,
      prodi: values.prodi,
      angkatan: values.angkatan,
      mode_terakhir: values.mode_terakhir,
      photoUrl: values.photoUrl,
      onboarded: true,
    });

    setIsAuthenticated(true);
    setUser((prev) => ({
      ...prev,
      nama: values.nama,
      prodi: values.prodi,
      angkatan: values.angkatan,
      mode_terakhir: values.mode_terakhir,
      photoUrl: values.photoUrl,
      onboarded: true,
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
      `Profil tersimpan di database: ${values.nama} (${JURUSAN_MAP[values.prodi]} '${String(
        values.angkatan
      ).slice(-2)})!`
    );
    if (route === '/login') {
      navigate('/pilih-mode');
    }
  };

  const handleUpdateProfilePhoto = async (photoUrl: string) => {
    await handleSaveProfileOnboarding({
      nama: user.nama,
      prodi: user.prodi,
      angkatan: user.angkatan,
      mode_terakhir: user.mode_terakhir,
      photoUrl,
    });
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

  const updateUserMode = async (mode: SessionMode, navigateToDashboard: boolean) => {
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
    if (navigateToDashboard) {
      navigate('/dashboard');
    }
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
      // Ignore network failure
    }
    showToast('Gagal membuka ruang fokus hening. Silakan coba lagi.');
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
      const isAutostart =
        window.sessionStorage.getItem('ruangbareng_autostart_active') === '1';
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RuangBareng-Uid': user.uid,
          ...(isAutostart ? { 'X-RuangBareng-Dev-Autostart': '1' } : {}),
        },
        credentials: 'include',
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
    if (joinedSessionIds.includes(session.id) || session.hostId === user.uid) {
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
    try {
      const isAutostart =
        window.sessionStorage.getItem('ruangbareng_autostart_active') === '1';
      const res = await fetch('/api/sessions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-RuangBareng-Uid': user.uid,
          ...(isAutostart ? { 'X-RuangBareng-Dev-Autostart': '1' } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          hostId: user.uid,
          hostNama: user.nama,
          courseKode,
          courseNama,
          jurusan: user.prodi,
          mode: user.mode_terakhir,
          tanggal: getTodayWibDateString(),
          jamMulai: '19:00',
          durasiMenit: 30,
          kapasitasMax: 4,
          deskripsi: `Spaced Review 30 menit untuk menguatkan retensi topik: ${topik}.`,
          vibes: 'diskusi',
          lokasi:
            user.mode_terakhir === 'offline'
              ? 'Perpustakaan UI'
              : 'https://meet.google.com',
          tagAkademik: 'Review Materi',
          isDropIn: false,
        }),
      });
      const data = await res.json();
      if (res.ok && data.session) {
        setSessions((prev) => [data.session, ...prev]);
        setMyCreatedSessionIds((prev) => [data.session.id, ...prev]);
        await saveStudySessionToFirestore(data.session);
        showToast(`Sesi Spaced Review 30 menit "${courseNama}" berhasil dibuat!`);
        navigate(`/sesi/${data.session.id}`);
      } else {
        showToast(data?.error || 'Gagal membuat sesi Spaced Review.');
      }
    } catch {
      showToast('Gagal membuat sesi Spaced Review.');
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
          matkulCocok: activeSession?.courseNama || 'Belajar Bareng',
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

  const handleExportUserData = () => {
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
  };

  const handleLogout = async () => {
    try {
      window.sessionStorage.removeItem('ruangbareng_session_user');
      window.sessionStorage.removeItem('ruangbareng_autostart_active');
    } catch {
      // Ignore storage error
    }
    await auth.signOut().catch(() => {});
    await fetch('/auth/logout', { method: 'POST' }).catch(() => {});
    setIsAuthenticated(false);
    showToast('Kamu telah keluar dari sesi akun RuangBareng.');
    navigate('/login');
  };

  // Detail Sesi handlers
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

  const handleEnqueueFeynman = (e: React.FormEvent) => {
    e.preventDefault();
    const topic = newFeynmanTopic.trim();
    if (!topic) {
      showToast('Tulis topik penjelasan terlebih dahulu.');
      return;
    }
    sendWsAction({
      type: 'FEYNMAN_ENQUEUE',
      userName: `${user.nama} (Kamu)`,
      topik: topic,
    });
    setNewFeynmanTopic('');
    showToast('Kamu masuk ke antrean Feynman Teach-Back (5 menit)!');
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendWsAction({
      type: 'CHAT_MESSAGE',
      userId: user.uid,
      userName: user.nama,
      userInitials: getUserInitials(user.nama),
      pesan: chatInput.trim(),
    });
    setChatInput('');
  };

  const handleCreateSessionForCourse = (
    courseName: string,
    programId: 'SI' | 'IK' | 'KA'
  ) => {
    const guard = evaluateCurriculumCreateSessionAccess({ isAuthenticated });
    if (!guard.allowed) {
      const msg =
        guard.notificationMessage ||
        'Anda harus login terlebih dahulu untuk membuat sesi belajar.';
      setAuthBlockNotification(msg);
      showToast(msg);
      return;
    }

    const jurusanCode: JurusanCode = programId === 'KA' ? 'AI' : programId;
    setFormJurusanFilter(jurusanCode);
    setFormCourseSearch(courseName);
    const matched = FASILKOM_COURSES.find(
      (c) => c.nama === courseName && c.jurusan === jurusanCode
    );
    if (matched) {
      setFormSelectedCourseKode(matched.kode);
    }
    navigate('/buat-sesi');
    showToast(`Mata kuliah "${courseName}" dipilih untuk sesi belajar baru.`);
  };

  const renderWorkspacePage = () => {
    if (route === '/dashboard') {
      return (
        <DashboardPage
          user={user}
          sessions={sessions}
          createdCount={createdSessions.length}
          joinedCount={joinedSessions.length}
          joinedSessionIds={joinedSessionIds}
          courseBreakdown={courseBreakdown}
          notifications={notifications}
          onNavigate={navigate}
          onDropInFocusNow={handleDropInFocusNow}
          onJoinSession={handleJoinSession}
        />
      );
    }

    if (route === '/ai-tutor') {
      return <AiTutorPage user={user} onShowToast={showToast} />;
    }

    if (route === '/admin-ai') {
      return <AiAdminMonitoringPage onShowToast={showToast} />;
    }

    if (route === '/buat-sesi') {
      return (
        <BuatSesiPage
          formMode={formMode}
          onChangeMode={setFormMode}
          formJurusanFilter={formJurusanFilter}
          onChangeJurusanFilter={setFormJurusanFilter}
          formCourseSearch={formCourseSearch}
          onChangeCourseSearch={setFormCourseSearch}
          filteredCourses={filteredFormCourses}
          formSelectedCourseKode={formSelectedCourseKode}
          onSelectCourseKode={setFormSelectedCourseKode}
          formTanggal={formTanggal}
          onChangeTanggal={setFormTanggal}
          formJamMulai={formJamMulai}
          onChangeJamMulai={setFormJamMulai}
          formKapasitas={formKapasitas}
          onChangeKapasitas={setFormKapasitas}
          formDurasi={formDurasi}
          onChangeDurasi={setFormDurasi}
          formTagAkademik={formTagAkademik}
          onChangeTagAkademik={setFormTagAkademik}
          formDeskripsi={formDeskripsi}
          onChangeDeskripsi={setFormDeskripsi}
          formVibes={formVibes}
          onChangeVibes={setFormVibes}
          formLokasiGedung={formLokasiGedung}
          formLokasiLat={formLokasiLat}
          formLokasiLng={formLokasiLng}
          formLokasiMapsUrl={formLokasiMapsUrl}
          onChangeOfflineLocation={(next) => {
            setFormLokasiGedung(next.lokasi);
            setFormLokasiLat(next.lat);
            setFormLokasiLng(next.lng);
            setFormLokasiMapsUrl(next.mapsUrl);
          }}
          formMeetUrl={formMeetUrl}
          onChangeMeetUrl={setFormMeetUrl}
          formError={formError}
          onSubmit={handleCreateSessionSubmit}
          onCancel={() => navigate('/dashboard')}
        />
      );
    }

    if (route === '/join-sesi') {
      return (
        <JoinSesiPage
          sessions={sessions}
          spotStatuses={spotStatuses}
          joinedSessionIds={joinedSessionIds}
          currentUserId={user.uid}
          searchQuery={joinSearchQuery}
          onChangeSearchQuery={setJoinSearchQuery}
          modeFilter={joinModeFilter}
          onChangeModeFilter={setJoinModeFilter}
          jurusanFilter={joinJurusanFilter}
          onChangeJurusanFilter={setJoinJurusanFilter}
          labOrClusterFilter={joinLabOrClusterFilter}
          onChangeLabOrClusterFilter={setJoinLabOrClusterFilter}
          onlyAvailable={joinOnlyAvailable}
          onToggleOnlyAvailable={() => setJoinOnlyAvailable((prev) => !prev)}
          selectedCampusSpotId={selectedCampusSpotId}
          onSelectCampusSpotId={setSelectedCampusSpotId}
          onJoinSession={handleJoinSession}
          onNavigate={navigate}
        />
      );
    }

    if (route === '/sesi-saya') {
      return (
        <SesiSayaPage
          createdSessions={createdSessions}
          joinedSessions={joinedSessions}
          spacedReviews={spacedReviews}
          onNavigate={navigate}
          onCancelSession={handleCancelSession}
          onLeaveSession={handleLeaveSession}
          onQuickCreateSpacedReview={handleQuickCreateSpacedReview}
        />
      );
    }

    if (route === '/profil') {
      return (
        <ProfilPage
          user={user}
          studyLogs={studyLogs}
          completedSessionsCount={mySessionsCount}
          favoritePartners={favoritePartners}
          motionMode={motionMode}
          onChangeMotionMode={(mode) => {
            setMotionMode(mode);
            const labelMap = {
              full: 'Penuh',
              reduced: 'Dikurangi',
              minimal: 'Minimal',
            };
            showToast(`Mode animasi diatur ke: ${labelMap[mode]}`);
          }}
          onOpenEditProfile={() => {
            setIsFirstTimeOnboarding(false);
            setIsOnboardingModalOpen(true);
          }}
          onUpdateProfilePhoto={handleUpdateProfilePhoto}
          onExportData={handleExportUserData}
          onLogout={handleLogout}
          onInvitePartner={(partnerName) => {
            showToast(`Mengajak ${partnerName} membuat sesi belajar baru!`);
            navigate('/buat-sesi');
          }}
          onNavigate={navigate}
        />
      );
    }

    if (route === '/kurikulum') {
      return (
        <CurriculumExplorerPage
          onCreateSessionForCourse={handleCreateSessionForCourse}
        />
      );
    }

    if (route.startsWith('/sesi/')) {
      return (
        <DetailSesiPage
          activeSession={activeSession}
          user={user}
          roomState={roomState}
          sessionGoals={sessionGoals}
          newGoalInput={newGoalInput}
          onChangeNewGoalInput={setNewGoalInput}
          onAddGoal={handleAddGoal}
          onToggleGoal={handleToggleGoal}
          newFeynmanTopic={newFeynmanTopic}
          onChangeNewFeynmanTopic={setNewFeynmanTopic}
          onEnqueueFeynman={handleEnqueueFeynman}
          chatInput={chatInput}
          onChangeChatInput={setChatInput}
          onSendChat={handleSendChat}
          isFocusViewOpen={isFocusViewOpen}
          onSetFocusViewOpen={setIsFocusViewOpen}
          joinedSessionIds={joinedSessionIds}
          favoritePartners={favoritePartners}
          onToggleFavoritePartner={handleToggleFavoritePartner}
          onLeaveSession={handleLeaveSession}
          onOpenCalendarModal={(sess) => setCalendarConfirmSession(sess)}
          onRoomStateSync={(nextState) => setRoomState(nextState)}
          onSendWsAction={sendWsAction}
          onShowToast={showToast}
          onNavigate={navigate}
        />
      );
    }

    return null;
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
        <div
          role="status"
          className="fixed bottom-24 lg:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-50 sm:max-w-md bg-navy text-ivory px-4 py-3 rounded-xl shadow-lg border-2 border-dandelion/70 flex items-center justify-between gap-3 animate-entrance"
        >
          <span className="font-label text-label-md">{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Tutup notifikasi"
            className="font-mono text-xs opacity-80 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Google Workspace Calendar Confirmation Modal */}
      {calendarConfirmSession && (
        <div
          className="fixed inset-0 z-50 bg-on-dandelion/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-confirm-modal-title"
        >
          <div className="bg-ivory border-2 border-navy/20 rounded-xl max-w-md w-full p-6 shadow-xl animate-modal-spring">
            <span className="font-label text-xs font-semibold text-navy uppercase tracking-wider block mb-1">
              Konfirmasi Google Calendar
            </span>
            <h3
              id="calendar-confirm-modal-title"
              className="font-headline font-bold text-lg text-navy mb-2"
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
                className="px-4 py-2 rounded-lg bg-light-surface-container-low hover:bg-pale-shell/40 text-xs font-semibold text-navy cursor-pointer"
              >
                Batal
              </button>
              <a
                href={`/api/sessions/${calendarConfirmSession.id}/ics`}
                onClick={() => {
                  showToast('File kalender (.ics) berhasil diunduh!');
                  setCalendarConfirmSession(null);
                }}
                className="px-4 py-2 rounded-lg bg-light-surface-container-lowest hover:bg-pale-shell/35 border border-light-outline-variant text-xs font-semibold text-navy cursor-pointer"
              >
                Unduh File .ics
              </a>
              <button
                type="button"
                disabled={calendarSyncing}
                onClick={handleConfirmSaveToGoogleCalendar}
                className="px-4 py-2 rounded-lg bg-navy hover:opacity-95 text-ivory text-xs font-semibold cursor-pointer"
              >
                {calendarSyncing ? 'Menyimpan...' : 'Ya, Simpan ke Google Calendar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Onboarding & Edit Profile Modal */}
      <OnboardingProfileModal
        isOpen={isOnboardingModalOpen}
        isFirstTimeOnboarding={isFirstTimeOnboarding}
        userEmail={user.email}
        initialValues={{
          nama: user.nama,
          prodi: user.prodi,
          angkatan: user.angkatan,
          mode_terakhir: user.mode_terakhir,
          photoUrl: user.photoUrl,
        }}
        onSave={handleSaveProfileOnboarding}
        onClose={() => setIsOnboardingModalOpen(false)}
      />

      {/* Unauthenticated Access-Blocked Notification Dialog (Viewport-Centered) */}
      {!isAuthenticated && authBlockNotification && (
        <div
          role="alert"
          aria-live="assertive"
          data-testid="curriculum-auth-block-alert"
          className="fixed inset-0 z-50 bg-on-dandelion/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-ivory border-2 border-strawberry rounded-xl max-w-md w-full p-6 shadow-xl animate-modal-spring flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-strawberry uppercase tracking-wider font-bold">
                Akses Diblokir
              </span>
              <h2 className="font-headline text-headline-sm text-navy">
                Anda harus login terlebih dahulu
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant leading-relaxed">
                {authBlockNotification} Silakan masuk menggunakan akun Google resmi Universitas Indonesia (@ui.ac.id) sebelum membuat sesi belajar.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setAuthBlockNotification(null)}
                className="px-4 py-2 rounded-lg bg-light-surface-container-low hover:bg-pale-shell/40 text-xs font-label font-semibold text-navy cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthBlockNotification(null);
                  navigate('/login');
                }}
                className="px-4 py-2 rounded-lg bg-navy hover:opacity-95 text-ivory text-xs font-label font-semibold cursor-pointer"
              >
                Masuk Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Route Switcher */}
      <div key={route} className="animate-page-transition">
        {(route === '/login' || (!isAuthenticated && route !== '/kurikulum')) && (
          <LoginPage
            sessions={sessions}
            isLoggingIn={isLoggingIn}
            loginError={loginError}
            onGoogleLogin={handleGoogleOAuthPopupLogin}
            onOpenCurriculum={() => navigate('/kurikulum')}
          />
        )}

        {isAuthenticated && route === '/pilih-mode' && (
          <PilihModePage
            user={user}
            onSelectMode={(mode) => updateUserMode(mode, true)}
          />
        )}

        {route === '/kurikulum' && !isAuthenticated ? (
          <div className="min-h-screen flex flex-col bg-ivory text-light-on-surface">
            <header className="sticky top-0 z-40 bg-navy text-ivory px-4 sm:px-6 h-16 flex items-center justify-between gap-4 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="rounded-lg bg-ivory px-2.5 py-1 flex items-center shrink-0">
                  <RuangBarengBrand compact />
                </div>
                <div className="hidden sm:flex items-center gap-2 min-w-0">
                  <MakaraBadge className="w-5 h-5 object-contain shrink-0" />
                  <span className="font-mono text-xs text-pale-shell truncate">
                    Kurikulum Resmi Fasilkom UI · SI · IK · KA
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthBlockNotification(null);
                  navigate('/login');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-dandelion text-on-dandelion hover:opacity-95 font-label text-label-md font-bold transition-opacity cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Kembali ke Halaman Masuk</span>
              </button>
            </header>
            <main className="flex-1">
              <CurriculumExplorerPage
                onCreateSessionForCourse={handleCreateSessionForCourse}
              />
            </main>
          </div>
        ) : (
          isAuthenticated &&
          route !== '/login' &&
          route !== '/pilih-mode' && (
            <AppShell
              route={route}
              user={user}
              mySessionsCount={mySessionsCount}
              notifications={notifications}
              isNotifOpen={isNotifOpen}
              onToggleNotif={() => setIsNotifOpen((prev) => !prev)}
              onMarkNotificationsRead={handleMarkNotificationsRead}
              onNavigate={navigate}
              onSwitchMode={(mode) => updateUserMode(mode, false)}
              onOpenEditProfile={() => {
                setIsFirstTimeOnboarding(false);
                setIsOnboardingModalOpen(true);
              }}
            >
              {renderWorkspacePage()}
            </AppShell>
          )
        )}
      </div>
    </div>
  );
}
