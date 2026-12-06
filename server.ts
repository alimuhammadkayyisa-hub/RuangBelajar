import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { FASILKOM_COURSES, FASILKOM_CAMPUS_SPOTS } from './src/data/courses.ts';
import {
  calculateCampusSpotStatus,
  generateIcsContent,
  swapDriverNavigator,
  type StudySessionRecord,
} from './src/utils/studyLogic.ts';

const PORT = Number(process.env.PORT) || 3000;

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

// Clean fresh-launch store: starts empty until real users create sessions
const serverSeedSessions: StudySessionRecord[] = [];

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
        current.poll = {
          question: msg.pollQuestion,
          codeSnippet: typeof msg.pollCodeSnippet === 'string' ? msg.pollCodeSnippet : '',
          options: msg.pollOptions as string[],
          correctIndex: Number(msg.correctIndex || 0),
          votesByUser: {},
          revealed: false,
        };
      }
      break;
    }
    case 'FEYNMAN_ENQUEUE': {
      if (typeof msg.userName === 'string' && typeof msg.topik === 'string') {
        const hasActive = current.feynmanQueue.some((f) => f.status === 'menjelaskan');
        current.feynmanQueue.push({
          id: `fq-${Date.now()}`,
          userName: msg.userName,
          topik: msg.topik,
          status: hasActive ? 'menunggu' : 'menjelaskan',
          remainingMinutes: 5,
        });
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
          userId: typeof msg.userId === 'string' ? msg.userId : 'user-1',
          userName: typeof msg.userName === 'string' ? msg.userName : 'Mahasiswa Fasilkom',
          userInitials: typeof msg.userInitials === 'string' ? msg.userInitials : 'MF',
          pesan: String(msg.pesan).trim(),
          waktu,
        });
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
    res.json({
      status: 'ready',
      database: 'connected',
      realtimeWebSockets: 'active',
      activeRooms: roomStates.size,
      activeSessions: serverSeedSessions.length,
      timestamp: new Date().toISOString(),
    });
  });

  // In-memory server-authoritative Notification & Profile store
  interface ServerNotificationItem {
    id: string;
    title: string;
    message: string;
    notificationType: 'session' | 'join' | 'profile' | 'review' | 'cancel';
    relatedSessionId?: string;
    isRead: boolean;
    createdAt: string;
  }

  const serverNotifications: ServerNotificationItem[] = [];

  function pushServerNotification(
    title: string,
    message: string,
    notificationType: ServerNotificationItem['notificationType'],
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
    const hostId = body.hostId || 'user-nina';
    const newSession: StudySessionRecord = {
      id: `sesi-${Date.now()}`,
      hostId,
      hostNama: body.hostNama || 'Mahasiswa Fasilkom UI',
      courseKode: body.courseKode || 'CSGE602040',
      courseNama: body.courseNama || 'Struktur Data & Algoritma',
      jurusan: body.jurusan || 'SI',
      mode: body.mode === 'online' ? 'online' : 'offline',
      tanggal: body.tanggal || '2026-04-20',
      jamMulai: body.jamMulai || '14:00',
      durasiMenit: durasi,
      kapasitasMax: kapasitas,
      pesertaCount: 1,
      pesertaIds: [hostId],
      deskripsi: body.deskripsi || 'Belajar bersama dan diskusi soal.',
      vibes: body.vibes || 'diskusi',
      lokasi: body.lokasi || 'Gedbar Lt. 2',
      lokasiLat: typeof body.lokasiLat === 'number' ? body.lokasiLat : undefined,
      lokasiLng: typeof body.lokasiLng === 'number' ? body.lokasiLng : undefined,
      lokasiMapsUrl: typeof body.lokasiMapsUrl === 'string' ? body.lokasiMapsUrl : undefined,
      tagAkademik: body.tagAkademik || 'Review Materi',
      isDropIn: Boolean(body.isDropIn),
      status: 'aktif',
    };
    serverSeedSessions.unshift(newSession);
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
      dropIn = {
        id: 'sesi-dropin-live',
        hostId: req.body?.hostId || 'system-fasilkom',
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
        pesertaIds: [req.body?.hostId || 'system-fasilkom'],
        deskripsi: 'Ruang fokus bersama kamera opsional / mic mute dengan Pomodoro 25/5 otomatis.',
        vibes: 'mute',
        lokasi: 'https://meet.google.com/fasilkom-hening-247',
        tagAkademik: 'TP',
        isDropIn: true,
        status: 'aktif',
      };
      serverSeedSessions.push(dropIn);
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
    const userId = String(req.body?.userId || '').trim();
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
    const userId = String(req.body?.userId || '').trim();
    if (target && target.pesertaCount > 1) {
      target.pesertaCount -= 1;
      if (userId && target.pesertaIds) {
        target.pesertaIds = target.pesertaIds.filter((id) => id !== userId);
      }
    }
    res.json({ ok: true, session: target || null });
  });

  // 8. Cancel / Soft-Delete Session (Preserves academic history per Section 12.1 & Rule 18): DELETE /api/sessions/:id
  app.delete('/api/sessions/:id', (req, res) => {
    const target = serverSeedSessions.find((s) => s.id === req.params.id);
    if (target) {
      target.status = 'dibatalkan';
      pushServerNotification(
        `Sesi Dibatalkan: ${target.courseNama}`,
        `Sesi ${target.courseKode} telah diubah statusnya menjadi dibatalkan.`,
        'cancel',
        target.id
      );
    }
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
    const ics = generateIcsContent(target);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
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

  // 11. Logout: POST /auth/logout
  app.post('/auth/logout', (_req, res) => {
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
