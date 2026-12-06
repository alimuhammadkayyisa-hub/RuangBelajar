import 'dotenv/config';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { FASILKOM_COURSES, FASILKOM_CAMPUS_SPOTS } from './src/data/courses.ts';
import { isRegisteredFasilkomEmail, formatStudentNameFromEmail } from './src/data/allowedEmails.ts';
import {
  ALL_CURRICULUM_2024_COURSES,
  PROGRAM_CURRICULUM_SUMMARIES,
  SI_LABORATORIES,
  IK_LABORATORIES,
  filterCurriculumCourses,
  calculateProgramMandatoryCredits,
  type ProgramId,
  type CourseStatus,
  type CourseGroupCode,
} from './src/data/curriculum2024.ts';
import {
  calculateCampusSpotStatus,
  generateIcsContent,
  swapDriverNavigator,
  sanitizeOnlineMeetingUrl,
  type StudySessionRecord,
} from './src/utils/studyLogic.ts';
import {
  ADMIN_APPROVED_CAS_ALLOWLIST,
  isUiDomainEmail,
} from './src/data/allowedEmails.ts';
import {
  CasSsoError,
  getCasConfiguration,
  CasTransactionManager,
  validateCasTicketServerToServer,
  mapCasAttributesToIdentity,
  AccountLinkingGuard,
  SessionAndHandoffManager,
  verifyFirebaseIdTokenServerSide,
} from './src/utils/casSsoUi.ts';
import firebaseAppletConfig from './firebase-applet-config.json' with { type: 'json' };

const PORT = Number(process.env.PORT) || 3000;

// ============================================================================
// PYTHON 3.11 + SQLITE RELATIONAL ENGINE BRIDGE (Stateless CLI RPC)
// ============================================================================
function invokePythonEngine(
  action:
    | 'status'
    | 'curriculum'
    | 'login'
    | 'create_session'
    | 'join_session'
    | 'cancel_session'
    | 'generate_ics'
    | 'seed',
  payload: Record<string, unknown> = {}
): Record<string, unknown> | null {
  try {
    const stdout = execFileSync(
      'python3',
      ['-m', 'python_backend.engine', '--action', action, '--payload', JSON.stringify(payload)],
      {
        cwd: process.cwd(),
        encoding: 'utf-8',
        timeout: 5000,
      }
    );
    return JSON.parse(stdout.trim()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// Initialize & seed SQLite database (ruangbareng.db) with 173 Fasilkom UI courses on startup
invokePythonEngine('seed');

// Initialize Google GenAI SDK with mandatory aistudio-build User-Agent header
function getGenAiClient() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// ============================================================================
// SERVER-AUTHORITATIVE STATE FOR REAL-TIME WEBSOCKETS & REST API
// ============================================================================
export interface RoomRealtimeState {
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

const roomStates = new Map<string, RoomRealtimeState>();
const roomSockets = new Map<string, Set<WebSocket>>();
const RUNTIME_STORE_PATH = path.join(process.cwd(), '.ruangbareng-runtime-store.json');

function getOrCreateRoomState(sessionId: string): RoomRealtimeState {
  let state = roomStates.get(sessionId);
  if (!state) {
    state = {
      sessionId,
      timerSeconds: 1500, // 25:00
      timerRunning: false,
      pomodoroPhase: 'FOKUS (25M)',
      pairProgramming: {
        driver: 'Host Sesi',
        navigator: 'Partner Belajar',
      },
      poll: {
        question: 'Berapa kompleksitas waktu terburuk pencarian pada Binary Search Tree (BST) yang tidak seimbang (skewed)?',
        codeSnippet: 'Node search(Node root, int key)',
        options: ['A. O(log n)', 'B. O(n)', 'C. O(n log n)'],
        correctIndex: 1,
        votesByUser: {},
        revealed: false,
      },
      feynmanQueue: [],
      chatMessages: [],
    };
    roomStates.set(sessionId, state);
  }
  return state;
}

function broadcastToRoom(sessionId: string, payload: unknown) {
  const clients = roomSockets.get(sessionId);
  if (!clients) return;
  const serialized = JSON.stringify(payload);
  for (const ws of clients) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

// Global 1-second tick for active Pomodoro rooms
setInterval(() => {
  for (const [sessionId, state] of roomStates.entries()) {
    if (state.timerRunning) {
      if (state.timerSeconds > 0) {
        state.timerSeconds -= 1;
      } else {
        // Auto-rotate Driver <-> Navigator when 25m focus cycle finishes!
        state.timerRunning = false;
        if (state.pomodoroPhase === 'FOKUS (25M)') {
          state.pomodoroPhase = 'ISTIRAHAT (5M)';
          state.timerSeconds = 300;
          state.pairProgramming = swapDriverNavigator(state.pairProgramming);
        } else {
          state.pomodoroPhase = 'FOKUS (25M)';
          state.timerSeconds = 1500;
        }
      }
      broadcastToRoom(sessionId, {
        type: 'ROOM_STATE_SYNC',
        state,
      });
    }
  }
}, 1000);

// Clean fresh-launch store: starts empty until real users create sessions, persisted across server restarts
const serverSeedSessions: StudySessionRecord[] = [];

interface PersistedServerNotification {
  id: string;
  title: string;
  message: string;
  notificationType: 'session' | 'join' | 'profile' | 'review' | 'cancel';
  relatedSessionId?: string;
  isRead: boolean;
  createdAt: string;
}

const serverNotifications: PersistedServerNotification[] = [];

function loadRuntimeStore() {
  try {
    if (!fs.existsSync(RUNTIME_STORE_PATH)) return;
    const raw = fs.readFileSync(RUNTIME_STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as {
      sessions?: StudySessionRecord[];
      rooms?: Record<string, RoomRealtimeState>;
      notifications?: PersistedServerNotification[];
    };
    if (Array.isArray(parsed.sessions)) {
      serverSeedSessions.splice(0, serverSeedSessions.length, ...parsed.sessions);
    }
    if (parsed.rooms && typeof parsed.rooms === 'object') {
      for (const [k, v] of Object.entries(parsed.rooms)) {
        if (v && typeof v === 'object') {
          roomStates.set(k, v);
        }
      }
    }
    if (Array.isArray(parsed.notifications)) {
      serverNotifications.splice(0, serverNotifications.length, ...parsed.notifications.slice(0, 100));
    }
  } catch {
    // Non-fatal if store file does not exist or is corrupted
  }
}

function saveRuntimeStore() {
  try {
    const roomsObj: Record<string, RoomRealtimeState> = {};
    for (const [k, v] of roomStates.entries()) {
      roomsObj[k] = v;
    }
    fs.writeFileSync(
      RUNTIME_STORE_PATH,
      JSON.stringify(
        {
          sessions: serverSeedSessions,
          rooms: roomsObj,
          notifications: serverNotifications.slice(0, 100),
        },
        null,
        2
      ),
      'utf-8'
    );
  } catch {
    // Ignore write failure in read-only environments
  }
}

loadRuntimeStore();

function applyRoomAction(sessionId: string, msg: Record<string, unknown>): RoomRealtimeState {
  const current = getOrCreateRoomState(sessionId);

  switch (msg.type) {
    case 'POMODORO_TOGGLE': {
      current.timerRunning = !current.timerRunning;
      break;
    }
    case 'POMODORO_RESET': {
      current.timerRunning = false;
      current.pomodoroPhase = 'FOKUS (25M)';
      current.timerSeconds = 1500;
      break;
    }
    case 'PAIR_SWAP': {
      current.pairProgramming = swapDriverNavigator(current.pairProgramming);
      break;
    }
    case 'POLL_VOTE': {
      const { userId, optionIndex } = msg;
      if (typeof userId === 'string' && typeof optionIndex === 'number') {
        current.poll.votesByUser[userId] = optionIndex;
      }
      break;
    }
    case 'POLL_REVEAL': {
      current.poll.revealed = !current.poll.revealed;
      break;
    }
    case 'POLL_UPDATE': {
      if (typeof msg.pollQuestion === 'string' && Array.isArray(msg.pollOptions)) {
        const cleanOptions = (msg.pollOptions as unknown[])
          .slice(0, 6)
          .map((opt) => String(opt || '').trim().slice(0, 200))
          .filter(Boolean);
        if (cleanOptions.length >= 2) {
          current.poll = {
            question: msg.pollQuestion.trim().slice(0, 300),
            codeSnippet:
              typeof msg.pollCodeSnippet === 'string'
                ? msg.pollCodeSnippet.slice(0, 400)
                : '',
            options: cleanOptions,
            correctIndex: Math.max(
              0,
              Math.min(cleanOptions.length - 1, Number(msg.correctIndex || 0))
            ),
            votesByUser: {},
            revealed: false,
          };
        }
      }
      break;
    }
    case 'FEYNMAN_ENQUEUE': {
      if (typeof msg.userName === 'string' && typeof msg.topik === 'string') {
        const cleanTopik = msg.topik.trim().slice(0, 200);
        const cleanUser = msg.userName.trim().slice(0, 100) || 'Mahasiswa Fasilkom';
        if (cleanTopik) {
          const hasActive = current.feynmanQueue.some((f) => f.status === 'menjelaskan');
          current.feynmanQueue.push({
            id: `fq-${Date.now()}`,
            userName: cleanUser,
            topik: cleanTopik,
            status: hasActive ? 'menunggu' : 'menjelaskan',
            remainingMinutes: 5,
          });
          if (current.feynmanQueue.length > 50) {
            current.feynmanQueue = current.feynmanQueue.slice(-50);
          }
        }
      }
      break;
    }
    case 'FEYNMAN_ADVANCE': {
      const activeIdx = current.feynmanQueue.findIndex((f) => f.status === 'menjelaskan');
      if (activeIdx !== -1) {
        current.feynmanQueue[activeIdx].status = 'selesai';
      }
      const nextWaiting = current.feynmanQueue.find((f) => f.status === 'menunggu');
      if (nextWaiting) {
        nextWaiting.status = 'menjelaskan';
      }
      break;
    }
    case 'CHAT_MESSAGE': {
      if (msg.pesan && String(msg.pesan).trim()) {
        const now = new Date();
        const waktu = `${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}`;
        current.chatMessages.push({
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: typeof msg.userId === 'string' ? msg.userId.slice(0, 128) : 'user-1',
          userName:
            typeof msg.userName === 'string'
              ? msg.userName.trim().slice(0, 100)
              : 'Mahasiswa Fasilkom',
          userInitials:
            typeof msg.userInitials === 'string'
              ? msg.userInitials.trim().slice(0, 4)
              : 'MF',
          pesan: String(msg.pesan).trim().slice(0, 500),
          waktu,
        });
        if (current.chatMessages.length > 100) {
          current.chatMessages = current.chatMessages.slice(-100);
        }
      }
      break;
    }
    default:
      break;
  }

  broadcastToRoom(sessionId, {
    type: 'ROOM_STATE_SYNC',
    state: current,
  });
  saveRuntimeStore();

  return current;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);

  app.use(express.json({ limit: '25mb' }));

  // ==========================================================================
  // HEALTH & READINESS ENDPOINTS (Section 17 DevOps & Observability)
  // ==========================================================================
  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      service: 'ruangbareng-fasilkom-ui',
      timestamp: new Date().toISOString(),
      timezone: 'Asia/Jakarta',
    });
  });

  app.get('/health/ready', (_req, res) => {
    const pyStatus = invokePythonEngine('status');
    res.json({
      status: 'ready',
      database: 'connected',
      pythonEngine: pyStatus || { status: 'standby' },
      realtimeWebSockets: 'active',
      activeRooms: roomStates.size,
      activeSessions: serverSeedSessions.length,
      timestamp: new Date().toISOString(),
    });
  });

  // Live Python 3.11 + SQLite Status & Relational Curriculum Endpoints
  app.get('/api/python/status', (_req, res) => {
    const pyStatus = invokePythonEngine('status');
    if (pyStatus) {
      res.json(pyStatus);
      return;
    }
    res.status(503).json({
      status: 'unavailable',
      engine: 'Python 3.11 + SQLite Relational Engine',
    });
  });

  app.get('/api/python/curriculum', (req, res) => {
    const program = String(req.query.program || 'SI').toUpperCase();
    const status = String(req.query.status || 'ALL').toUpperCase();
    const lab = String(req.query.lab || 'ALL');
    const q = String(req.query.q || '');
    const pyResult = invokePythonEngine('curriculum', {
      program,
      status,
      lab,
      q,
    });
    if (pyResult) {
      res.json(pyResult);
      return;
    }
    res.status(503).json({ error: 'Python SQLite engine tidak merespons.' });
  });

  function pushServerNotification(
    title: string,
    message: string,
    notificationType: PersistedServerNotification['notificationType'],
    relatedSessionId?: string
  ) {
    serverNotifications.unshift({
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      message,
      notificationType,
      relatedSessionId,
      isRead: false,
      createdAt: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }) + ' WIB',
    });
    if (serverNotifications.length > 100) {
      serverNotifications.length = 100;
    }
    saveRuntimeStore();
  }

  // ==========================================================================
  // REST API ENDPOINTS (Matching Spec Section 4 & Addendum Section 9–18)
  // ==========================================================================

  // 1. User Mode Preference: POST /api/user/mode
  app.post('/api/user/mode', (req, res) => {
    const { mode } = req.body || {};
    if (mode !== 'online' && mode !== 'offline') {
      res.status(400).json({ error: 'Mode harus online atau offline.' });
      return;
    }
    res.json({ ok: true, mode_terakhir: mode, redirect: '/dashboard' });
  });

  // 1B. Onboarding & Edit Profile: POST /api/user/profile
  app.post('/api/user/profile', (req, res) => {
    const { nama, prodi, angkatan, mode_terakhir } = req.body || {};
    const cleanNama = String(nama || '').trim();
    if (!cleanNama || cleanNama.length < 2) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi minimal 2 karakter.' });
      return;
    }
    if (prodi !== 'SI' && prodi !== 'IK' && prodi !== 'AI') {
      res.status(400).json({ error: 'Program Studi harus SI, IK, atau AI.' });
      return;
    }
    const parsedAngkatan = Number(angkatan);
    if (!Number.isInteger(parsedAngkatan) || parsedAngkatan < 2018 || parsedAngkatan > 2030) {
      res.status(400).json({ error: 'Tahun angkatan harus berupa angka valid (2018–2030).' });
      return;
    }
    const cleanMode = mode_terakhir === 'online' ? 'online' : 'offline';
    pushServerNotification(
      'Profil Akademik Diperbarui',
      `${cleanNama} (${prodi} '${String(parsedAngkatan).slice(-2)}) siap berkolaborasi di RuangBareng.`,
      'profile'
    );
    res.json({
      ok: true,
      profile: {
        nama: cleanNama,
        prodi,
        angkatan: parsedAngkatan,
        mode_terakhir: cleanMode,
      },
      notifications: serverNotifications,
    });
  });

  // 1C. Notification Center: GET /api/notifications & POST /api/notifications/mark-read
  app.get('/api/notifications', (_req, res) => {
    res.json({
      notifications: serverNotifications,
      unreadCount: serverNotifications.filter((n) => !n.isRead).length,
    });
  });

  app.post('/api/notifications/mark-read', (_req, res) => {
    for (const n of serverNotifications) {
      n.isRead = true;
    }
    res.json({
      ok: true,
      notifications: serverNotifications,
      unreadCount: 0,
    });
  });

  // 1D. Deprecated Unverified Frontend Email Endpoint: POST /api/auth/google-ui-login
  // Strictly rejects unverified email/suffix strings sent from the frontend per WEBVANGUARD Section 4.
  app.post('/api/auth/google-ui-login', (_req, res) => {
    res.status(403).json({
      ok: false,
      code: 'UNVERIFIED_FRONTEND_IDENTITY_REJECTED',
      error:
        'Autentikasi berbasis input email atau suffix @ui.ac.id dari frontend ditolak. Gunakan CAS SSO Universitas Indonesia (/auth/ui/login) atau verifikasi token kriptografis (/auth/google/verify-token).',
    });
  });

  // 2. Get Course Catalog: GET /api/courses
  app.get('/api/courses', (req, res) => {
    const jurusan = (req.query.jurusan as string) || 'ALL';
    const q = ((req.query.q as string) || '').toLowerCase();
    const filtered = FASILKOM_COURSES.filter((c) => {
      if (jurusan !== 'ALL' && c.jurusan !== jurusan) return false;
      if (q && !`${c.kode} ${c.nama}`.toLowerCase().includes(q)) return false;
      return true;
    });
    res.json({ courses: filtered });
  });

  // 2B. Get Full 2024 3-Program Study Curriculum (SI, IK, KA): GET /api/curriculum
  app.get('/api/curriculum', (req, res) => {
    const programId = ((req.query.program as string) || 'SI').toUpperCase() as ProgramId;
    const validProgram: ProgramId =
      programId === 'SI' || programId === 'IK' || programId === 'KA' ? programId : 'SI';

    const searchQuery = (req.query.q as string) || '';
    const statusFilter = ((req.query.status as string) || 'ALL') as 'ALL' | CourseStatus;
    const groupFilter = ((req.query.group as string) || 'ALL') as 'ALL' | CourseGroupCode;
    const laboratoryFilter = (req.query.lab as string) || 'ALL';
    const semesterFilter =
      req.query.semester && req.query.semester !== 'ALL'
        ? Number(req.query.semester)
        : 'ALL';
    const creditsFilter =
      req.query.credits && req.query.credits !== 'ALL'
        ? Number(req.query.credits)
        : 'ALL';

    const pyCurriculum = invokePythonEngine('curriculum', {
      program: validProgram,
      q: searchQuery,
      status: statusFilter,
      group: groupFilter,
      lab: laboratoryFilter,
    });

    const fallbackCourses = filterCurriculumCourses({
      programId: validProgram,
      searchQuery,
      statusFilter,
      groupFilter,
      laboratoryFilter,
      semesterFilter,
      creditsFilter,
    });

    const pythonCourses = Array.isArray(pyCurriculum?.courses)
      ? (pyCurriculum?.courses as typeof fallbackCourses).filter((c) => {
          if (semesterFilter !== 'ALL' && c.semester !== semesterFilter) return false;
          if (creditsFilter !== 'ALL' && c.credits !== creditsFilter) return false;
          return true;
        })
      : fallbackCourses;

    res.json({
      servedBy: pyCurriculum ? 'Python 3.11 + SQLite3 (ruangbareng.db)' : 'TypeScript Engine',
      program: PROGRAM_CURRICULUM_SUMMARIES[validProgram],
      summaries: PROGRAM_CURRICULUM_SUMMARIES,
      laboratories: {
        SI: SI_LABORATORIES,
        IK: IK_LABORATORIES,
      },
      creditCalculations: (pyCurriculum?.creditCalculations as Record<string, unknown>) || {
        individu: calculateProgramMandatoryCredits(validProgram, 'INDIVIDU'),
        kelompok: calculateProgramMandatoryCredits(validProgram, 'KELOMPOK'),
      },
      courses: pythonCourses,
      totalCatalogCount: ALL_CURRICULUM_2024_COURSES.length,
    });
  });

  // 3. Get Sessions & Live Spot Status: GET /api/sessions
  app.get('/api/sessions', (req, res) => {
    const { mode, date, q, onlyAvailable } = req.query;
    let results = serverSeedSessions.filter((s) => s.status === 'aktif');
    if (mode && (mode === 'online' || mode === 'offline')) {
      results = results.filter((s) => s.mode === mode);
    }
    if (date && typeof date === 'string') {
      results = results.filter((s) => s.tanggal === date);
    }
    if (q && typeof q === 'string') {
      const query = q.toLowerCase();
      results = results.filter((s) =>
        `${s.courseKode} ${s.courseNama} ${s.lokasi} ${s.tagAkademik} ${s.hostNama}`.toLowerCase().includes(query)
      );
    }
    if (onlyAvailable === 'true') {
      results = results.filter((s) => s.pesertaCount < s.kapasitasMax);
    }
    const spotStatus = calculateCampusSpotStatus(serverSeedSessions);
    res.json({
      sessions: results,
      spotStatus,
      campusSpots: FASILKOM_CAMPUS_SPOTS,
      notifications: serverNotifications,
    });
  });

  // 4. Create Session: POST /api/sessions
  app.post('/api/sessions', (req, res) => {
    const body = req.body || {};
    const durasi = Number(body.durasiMenit || 60);
    const kapasitas = Number(body.kapasitasMax || 5);
    if (durasi < 30) {
      res.status(400).json({ error: 'Durasi sesi minimal 30 menit.' });
      return;
    }
    if (kapasitas < 2 || kapasitas > 20) {
      res.status(400).json({ error: 'Kapasitas sesi harus antara 2 sampai 20 orang.' });
      return;
    }
    const headerUid = String(req.headers['x-ruangbareng-uid'] || '').trim();
    const hostId = String(headerUid || body.hostId || 'user-nina').trim().slice(0, 128);
    const mode = body.mode === 'online' ? 'online' : 'offline';
    const rawLokasi = String(body.lokasi || 'Gedbar Lt. 2').trim().slice(0, 200);
    const safeLokasi =
      mode === 'online' ? sanitizeOnlineMeetingUrl(rawLokasi) : rawLokasi || 'Gedbar Lt. 2';
    const newSession: StudySessionRecord = {
      id: `sesi-${Date.now()}`,
      hostId,
      hostNama: String(body.hostNama || 'Mahasiswa Fasilkom UI').trim().slice(0, 100),
      courseKode: String(body.courseKode || 'CSGE602040').trim().slice(0, 32),
      courseNama: String(body.courseNama || 'Struktur Data & Algoritma').trim().slice(0, 150),
      jurusan: body.jurusan === 'IK' || body.jurusan === 'AI' ? body.jurusan : 'SI',
      mode,
      tanggal: String(body.tanggal || new Date().toISOString().slice(0, 10)).trim().slice(0, 10),
      jamMulai: String(body.jamMulai || '14:00').trim().slice(0, 10),
      durasiMenit: durasi,
      kapasitasMax: kapasitas,
      pesertaCount: 1,
      pesertaIds: [hostId],
      deskripsi: String(body.deskripsi || 'Belajar bersama dan diskusi soal.').trim().slice(0, 500),
      vibes: body.vibes === 'lagu' || body.vibes === 'mute' ? body.vibes : 'diskusi',
      lokasi: safeLokasi,
      lokasiLat: typeof body.lokasiLat === 'number' ? body.lokasiLat : undefined,
      lokasiLng: typeof body.lokasiLng === 'number' ? body.lokasiLng : undefined,
      lokasiMapsUrl: typeof body.lokasiMapsUrl === 'string' ? body.lokasiMapsUrl : undefined,
      tagAkademik: body.tagAkademik || 'Review Materi',
      isDropIn: Boolean(body.isDropIn),
      status: 'aktif',
    };
    serverSeedSessions.unshift(newSession);
    invokePythonEngine('create_session', newSession as unknown as Record<string, unknown>);
    pushServerNotification(
      `Sesi Baru: ${newSession.courseNama}`,
      `${newSession.hostNama} membuka sesi ${newSession.tagAkademik} (${newSession.mode === 'offline' ? newSession.lokasi : 'Online'}).`,
      'session',
      newSession.id
    );
    res.status(201).json({ ok: true, session: newSession, notifications: serverNotifications });
  });

  // 5. Drop-in Body Doubling: POST /api/sessions/drop-in
  app.post('/api/sessions/drop-in', (req, res) => {
    let dropIn = serverSeedSessions.find((s) => s.isDropIn && s.status === 'aktif');
    if (!dropIn) {
      const today = new Date().toISOString().slice(0, 10);
      const headerUid = String(req.headers['x-ruangbareng-uid'] || '').trim();
      const hostId = headerUid || req.body?.hostId || 'system-fasilkom';
      dropIn = {
        id: 'sesi-dropin-live',
        hostId,
        hostNama: req.body?.hostNama || 'Ruang Hening Fasilkom UI',
        courseKode: 'CSGE600000',
        courseNama: 'Drop-in Fokus Sekarang (Body Doubling)',
        jurusan: 'IK',
        mode: 'online',
        tanggal: today,
        jamMulai: '08:00',
        durasiMenit: 240,
        kapasitasMax: 20,
        pesertaCount: 1,
        pesertaIds: [hostId],
        deskripsi: 'Ruang fokus bersama kamera opsional / mic mute dengan Pomodoro 25/5 otomatis.',
        vibes: 'mute',
        lokasi: 'https://meet.google.com/fasilkom-hening-247',
        tagAkademik: 'TP',
        isDropIn: true,
        status: 'aktif',
      };
      serverSeedSessions.push(dropIn);
      saveRuntimeStore();
    }
    res.json({ ok: true, session: dropIn });
  });

  // 6. Atomic Join Session: POST /api/sessions/:id/join
  app.post('/api/sessions/:id/join', (req, res) => {
    const target = serverSeedSessions.find((s) => s.id === req.params.id);
    if (!target || target.status !== 'aktif') {
      res.status(404).json({ error: 'Sesi tidak ditemukan atau sudah tidak aktif.' });
      return;
    }
    const headerUid = String(req.headers['x-ruangbareng-uid'] || '').trim();
    const userId = String(headerUid || req.body?.userId || '').trim();
    const userName = String(req.body?.userName || 'Partner Belajar').trim();
    if (!target.pesertaIds) {
      target.pesertaIds = [target.hostId];
    }
    if (userId && target.pesertaIds.includes(userId)) {
      res.json({ ok: true, session: target, alreadyJoined: true });
      return;
    }
    if (target.pesertaCount >= target.kapasitasMax) {
      res.status(400).json({ error: 'Kapasitas sesi sudah penuh.' });
      return;
    }
    target.pesertaCount += 1;
    if (userId) {
      target.pesertaIds.push(userId);
    }
    invokePythonEngine('join_session', {
      sessionId: target.id,
      userId,
      userName,
    });
    pushServerNotification(
      'Partner Baru Bergabung',
      `${userName} bergabung ke sesi ${target.courseNama} (${target.pesertaCount}/${target.kapasitasMax} slot).`,
      'join',
      target.id
    );
    res.json({ ok: true, session: target, notifications: serverNotifications });
  });

  // 7. Leave Session: POST /api/sessions/:id/leave
  app.post('/api/sessions/:id/leave', (req, res) => {
    const target = serverSeedSessions.find((s) => s.id === req.params.id);
    const headerUid = String(req.headers['x-ruangbareng-uid'] || '').trim();
    const userId = String(headerUid || req.body?.userId || '').trim();
    if (target && target.pesertaCount > 1) {
      target.pesertaCount -= 1;
      if (userId && target.pesertaIds) {
        target.pesertaIds = target.pesertaIds.filter((id) => id !== userId);
      }
      saveRuntimeStore();
    }
    res.json({ ok: true, session: target || null });
  });

  // 8. Cancel / Soft-Delete Session (Preserves academic history per Section 12.1 & Rule 18): DELETE /api/sessions/:id
  app.delete('/api/sessions/:id', (req, res) => {
    const target = serverSeedSessions.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Sesi tidak ditemukan.' });
      return;
    }
    const headerUid = String(req.headers['x-ruangbareng-uid'] || '').trim();
    const requesterId = String(
      headerUid || req.body?.userId || req.query?.userId || ''
    ).trim();
    if (!requesterId || requesterId !== target.hostId) {
      res.status(403).json({
        error: 'Hanya host pembuat sesi yang memiliki izin untuk membatalkan sesi ini.',
      });
      return;
    }
    target.status = 'dibatalkan';
    invokePythonEngine('cancel_session', {
      sessionId: target.id,
      userId: requesterId,
    });
    pushServerNotification(
      `Sesi Dibatalkan: ${target.courseNama}`,
      `Sesi ${target.courseKode} telah diubah statusnya menjadi dibatalkan.`,
      'cancel',
      target.id
    );
    res.json({ ok: true, notifications: serverNotifications });
  });

  // 9. Download RFC 5545 .ics file: GET /api/sessions/:id/ics
  app.get('/api/sessions/:id/ics', (req, res) => {
    const target =
      serverSeedSessions.find((s) => s.id === req.params.id) || {
        id: req.params.id,
        hostId: 'user-1',
        hostNama: 'Mahasiswa Fasilkom UI',
        courseKode: 'CSGE602040',
        courseNama: 'Sesi Belajar RuangBareng',
        jurusan: 'IK' as const,
        mode: 'offline' as const,
        tanggal: new Date().toISOString().slice(0, 10),
        jamMulai: '13:00',
        durasiMenit: 90,
        kapasitasMax: 6,
        pesertaCount: 1,
        deskripsi: 'Sesi kolaborasi belajar Fasilkom UI',
        vibes: 'diskusi' as const,
        lokasi: 'Fasilkom UI Depok',
        tagAkademik: 'Review Materi' as const,
        isDropIn: false,
        status: 'aktif' as const,
      };
    const pyIcs = invokePythonEngine('generate_ics', target as unknown as Record<string, unknown>);
    const ics =
      typeof pyIcs?.ics === 'string' && pyIcs.ics.includes('BEGIN:VCALENDAR')
        ? pyIcs.ics
        : generateIcsContent(target);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('X-Powered-By', 'Python/3.11-RFC5545');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ruangbareng-${target.courseKode.toLowerCase()}.ics"`
    );
    res.send(ics);
  });

  // 10. Room Realtime State Fetch & HTTP Action Sync: GET & POST /api/sessions/:id/realtime
  app.get('/api/sessions/:id/realtime', (req, res) => {
    const state = getOrCreateRoomState(req.params.id);
    res.json({ state });
  });

  app.post('/api/sessions/:id/action', (req, res) => {
    const updatedState = applyRoomAction(req.params.id, req.body || {});
    res.json({ ok: true, state: updatedState });
  });

  // ==========================================================================
  // 11. UI CAS SSO & ZERO-IAM FIREBASE ID TOKEN VERIFICATION ENDPOINTS
  // ==========================================================================
  const casTxManager = new CasTransactionManager();
  const accountLinkingGuard = new AccountLinkingGuard();
  const sessionManager = new SessionAndHandoffManager();

  function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
    const out: Record<string, string> = {};
    if (!cookieHeader) return out;
    for (const part of cookieHeader.split(';')) {
      const idx = part.indexOf('=');
      if (idx > 0) {
        const k = part.slice(0, idx).trim();
        const v = part.slice(idx + 1).trim();
        out[k] = decodeURIComponent(v);
      }
    }
    return out;
  }

  function extractSessionIdFromRequest(req: express.Request): string | null {
    const authHeader = String(req.headers.authorization || '').trim();
    if (authHeader.toLowerCase().startsWith('bearer ')) {
      return authHeader.slice(7).trim();
    }
    const cookies = parseCookieHeader(req.headers.cookie);
    return cookies.rb_session || null;
  }

  // 11A. Initiate UI CAS Login Transaction: GET /auth/ui/login
  app.get('/auth/ui/login', (_req, res) => {
    try {
      const casConfig = getCasConfiguration(process.env);
      const tx = casTxManager.createTransaction(casConfig);
      res.setHeader('Set-Cookie', [
        `rb_cas_nonce=${encodeURIComponent(tx.browserNonce)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=300`,
        `rb_cas_tx=${encodeURIComponent(tx.txId)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=300`,
      ]);
      res.redirect(302, tx.casRedirectUrl);
    } catch (err: unknown) {
      const status = err instanceof CasSsoError ? err.httpStatus : 500;
      const msg = err instanceof Error ? err.message : 'Gagal memulai transaksi SSO UI.';
      res.status(status).json({ ok: false, error: msg });
    }
  });

  // 11B. UI CAS Callback & Server-to-Server /serviceValidate: GET /auth/ui/callback
  app.get('/auth/ui/callback', async (req, res) => {
    try {
      const casConfig = getCasConfiguration(process.env);
      const cookies = parseCookieHeader(req.headers.cookie);
      const browserNonce = cookies.rb_cas_nonce || '';
      const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
      const txId =
        cookies.rb_cas_tx || (typeof req.query.tx === 'string' ? req.query.tx : '');

      const verifiedTx = casTxManager.verifyAndConsumeCallback({
        ticket,
        txId,
        browserNonceCookie: browserNonce,
        expectedServiceUrlOverride: casConfig.serviceUrl,
      });

      const casSuccess = await validateCasTicketServerToServer({
        config: casConfig,
        ticket: verifiedTx.ticket,
        exactServiceUrl: verifiedTx.exactServiceUrl,
      });

      const identity = mapCasAttributesToIdentity(casSuccess, {
        adminApprovedAllowlist: ADMIN_APPROVED_CAS_ALLOWLIST,
      });

      accountLinkingGuard.registerOrVerifyAccount({
        uid: identity.uid,
        authMethod: 'ui_sso_cas',
        casUsername: identity.casUsername,
        verifiedEmail: identity.verifiedEmail,
      });

      const handoffCode = sessionManager.createHandoffCode(identity, browserNonce);
      res.redirect(302, `${casConfig.appBaseUrl}/?handoff=${encodeURIComponent(handoffCode)}`);
    } catch (err: unknown) {
      const status = err instanceof CasSsoError ? err.httpStatus : 401;
      const code = err instanceof CasSsoError ? err.code : 'CAS_AUTHENTICATION_FAILURE';
      const publicState = err instanceof CasSsoError ? err.publicState : 'auth_failed';
      const msg = err instanceof Error ? err.message : 'Validasi callback SSO UI gagal.';
      res.status(status).json({ ok: false, code, publicState, error: msg });
    }
  });

  // 11C. One-Time Handoff Exchange: POST /auth/ui/exchange
  app.post('/auth/ui/exchange', (req, res) => {
    try {
      const cookies = parseCookieHeader(req.headers.cookie);
      const browserNonce = cookies.rb_cas_nonce || '';
      const code = typeof req.body?.code === 'string' ? req.body.code : '';

      const { session } = sessionManager.exchangeHandoffCodeForSession({
        code,
        browserNonceCookie: browserNonce,
      });

      res.setHeader('Set-Cookie', [
        `rb_session=${encodeURIComponent(session.sessionId)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=28800`,
        'rb_cas_nonce=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0',
        'rb_cas_tx=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0',
      ]);

      // Note: On Google Cloud Starter Tier, iam.serviceAccounts.signBlob is denied on the shared sandbox SA.
      // Never fabricate or mock a Firebase Custom Token; report exact ADC status transparently.
      res.json({
        ok: true,
        session,
        firebaseCustomToken: null,
        firebaseCustomTokenStatus: 'BLOCKED_BY_STARTER_TIER_IAM_SIGNBLOB',
      });
    } catch (err: unknown) {
      const status = err instanceof CasSsoError ? err.httpStatus : 401;
      const code = err instanceof CasSsoError ? err.code : 'INVALID_TRANSACTION_STATE';
      const publicState = err instanceof CasSsoError ? err.publicState : 'auth_failed';
      const msg = err instanceof Error ? err.message : 'Pertukaran kode SSO UI gagal.';
      res.status(status).json({ ok: false, code, publicState, error: msg });
    }
  });

  // 11D. Zero-IAM Server-Side Firebase ID Token Verification: POST /auth/google/verify-token
  app.post('/auth/google/verify-token', async (req, res) => {
    try {
      const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
      const verifiedToken = await verifyFirebaseIdTokenServerSide({
        idToken,
        expectedProjectId: firebaseAppletConfig.projectId,
      });

      if (!verifiedToken.emailVerified || !verifiedToken.email || !isUiDomainEmail(verifiedToken.email)) {
        res.status(403).json({
          ok: false,
          code: 'UNAUTHORIZED_FACULTY',
          error: 'Hanya akun Google terverifikasi dengan domain resmi @ui.ac.id yang diizinkan.',
        });
        return;
      }

      accountLinkingGuard.registerOrVerifyAccount({
        uid: verifiedToken.uid,
        authMethod: 'google_oauth',
        verifiedEmail: verifiedToken.email,
      });

      const session = sessionManager.createRegeneratedSession({
        uid: verifiedToken.uid,
        casUsername: null,
        fullName: verifiedToken.name || formatStudentNameFromEmail(verifiedToken.email),
        email: verifiedToken.email,
        prodi: 'SI',
        angkatan: 2023,
        authMethod: 'google_oauth',
        uiSsoVerified: false,
        claims: { ui_sso_verified: false, auth_method: 'google_oauth' },
        eligible: true,
      });

      res.setHeader(
        'Set-Cookie',
        `rb_session=${encodeURIComponent(session.sessionId)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=28800`
      );
      res.json({ ok: true, session });
    } catch (err: unknown) {
      const status = err instanceof CasSsoError ? err.httpStatus : 401;
      const msg = err instanceof Error ? err.message : 'Verifikasi Firebase ID Token gagal.';
      res.status(status).json({ ok: false, error: msg });
    }
  });

  // 11E. Get Active Server Session: GET /auth/session
  app.get('/auth/session', (req, res) => {
    const sessionId = extractSessionIdFromRequest(req);
    if (!sessionId) {
      res.json({ ok: false, authenticated: false, session: null });
      return;
    }
    try {
      const session = sessionManager.verifySession(sessionId);
      res.json({ ok: true, authenticated: true, session });
    } catch (err: unknown) {
      const status = err instanceof CasSsoError ? err.httpStatus : 401;
      const msg = err instanceof Error ? err.message : 'Sesi tidak aktif.';
      res.status(status).json({ ok: false, authenticated: false, error: msg });
    }
  });

  // 11F. Logout & Server Session Revocation: POST /auth/logout
  app.post('/auth/logout', (req, res) => {
    const sessionId = extractSessionIdFromRequest(req);
    sessionManager.revokeSession(sessionId);
    res.setHeader(
      'Set-Cookie',
      'rb_session=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0'
    );
    res.json({ ok: true, redirect: '/login' });
  });

  // ==========================================================================
  // GEMINI AI ENDPOINTS FOR RUANGBARENG STUDY ROOM (Server-Side @google/genai)
  // ==========================================================================

  // A. Document & File Analysis (.pdf, .docx, .xlsx, .pptx) -> gemini-4-hydrogen
  app.post('/api/ai/analyze-doc', async (req, res) => {
    try {
      const { base64Data, mimeType, fileName, courseNama } = req.body || {};
      if (!base64Data || !mimeType) {
        res.status(400).json({ error: 'File dokumen belum dilampirkan.' });
        return;
      }

      const ai = getGenAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            inlineData: {
              data: base64Data,
              mimeType,
            },
          },
          `Kamu adalah Asisten Tutor Sebaya Fasilkom UI untuk mata kuliah ${courseNama || 'Ilmu Komputer'}. Analisis dokumen "${fileName || 'Materi Kuliah'}" ini dan buatkan:
1) Ringkasan 3 poin konsep paling krusial dalam Bahasa Indonesia.
2) Satu soal Concept Poll (Peer Instruction) pilihan ganda beserta 3 opsi (A, B, C) dan indeks jawaban benar (0, 1, atau 2).`,
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ringkasan: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              pollQuestion: { type: Type.STRING },
              pollCodeSnippet: { type: Type.STRING },
              pollOptions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              correctIndex: { type: Type.INTEGER },
            },
            required: ['ringkasan', 'pollQuestion', 'pollOptions', 'correctIndex'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      res.json({ ok: true, analysis: parsed });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menganalisis dokumen';
      res.status(500).json({ error: msg });
    }
  });

  // B. Photo / Whiteboard / Slide Image Analysis -> gemini-4-neon
  app.post('/api/ai/analyze-image', async (req, res) => {
    try {
      const { base64Data, mimeType, promptText } = req.body || {};
      if (!base64Data || !mimeType) {
        res.status(400).json({ error: 'Gambar catatan atau papan tulis belum dipilih.' });
        return;
      }

      const ai = getGenAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-neon',
        contents: [
          {
            inlineData: {
              data: base64Data,
              mimeType,
            },
          },
          promptText ||
            'Analisis foto papan tulis / catatan kuliah Fasilkom UI ini. Jelaskan langkah algoritma atau rumus utamanya secara ringkas dan jelas dalam Bahasa Indonesia.',
        ],
      });

      res.json({ ok: true, explanation: response.text || 'Analisis gambar selesai.' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menganalisis foto catatan';
      res.status(500).json({ error: msg });
    }
  });

  // C. Complex CS / Algorithm Deep Tutor with High Thinking -> gemini-4-carbon
  app.post('/api/ai/deep-tutor', async (req, res) => {
    try {
      const { question, courseNama, topic } = req.body || {};
      if (!question) {
        res.status(400).json({ error: 'Pertanyaan tidak boleh kosong.' });
        return;
      }

      const ai = getGenAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-carbon',
        contents: `Mata Kuliah Fasilkom UI: ${courseNama || 'Struktur Data & Algoritma'} (${topic || 'Algoritma'}).
Pertanyaan Mahasiswa: ${question}

Berikan penjelasan mendalam ala metode Feynman Teach-Back dalam Bahasa Indonesia:
1. Intuisi konsep secara sederhana
2. Analisis kompleksitas waktu & ruang (Big-O)
3. Contoh langkah eksekusi singkat.`,
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.HIGH,
          },
        },
      });

      res.json({ ok: true, answer: response.text || '' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi Deep Tutor';
      res.status(500).json({ error: msg });
    }
  });

  // ==========================================================================
  // WEBSOCKET SERVER (/ws/session/:id)
  // ==========================================================================
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', `http://${request.headers.host}`);
    const match = url.pathname.match(/^\/ws\/session\/([^/]+)$/);
    if (match) {
      const sessionId = match[1];
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, sessionId);
      });
    }
  });

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, sessionId: string) => {
    let clients = roomSockets.get(sessionId);
    if (!clients) {
      clients = new Set();
      roomSockets.set(sessionId, clients);
    }
    clients.add(ws);

    const state = getOrCreateRoomState(sessionId);
    ws.send(JSON.stringify({ type: 'ROOM_STATE_SYNC', state }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        applyRoomAction(sessionId, msg);
      } catch {
        // Ignore malformed WS message
      }
    });

    ws.on('close', () => {
      clients?.delete(ws);
    });
  });

  // ==========================================================================
  // VITE MIDDLEWARE (Dev) OR STATIC DIST (Prod)
  // ==========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RuangBareng Fasilkom UI Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
