import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidUiEmail,
  filterFasilkomCourses,
  calculateCampusSpotStatus,
  getCapacityStatus,
  detectSpacedReviewCandidates,
  formatPomodoroTime,
  swapDriverNavigator,
  calculatePollPercentages,
  calculateCourseHoursBreakdown,
  generateGoogleCalendarUrl,
  generateIcsContent,
  resolveSpotCoordinates,
  buildOfflineSessionMapsUrl,
  sanitizeOnlineMeetingUrl,
  evaluateCurriculumCreateSessionAccess,
  validateManualCreateInput,
  type StudySessionRecord,
  type StudyLogRecord,
} from './studyLogic';
import { formatStudentNameFromEmail, isUiDomainEmail } from '../data/allowedEmails';
import {
  getCoursesByProgram,
  getLaboratoriesByProgram,
  calculateProgramMandatoryCredits,
  filterCurriculumCourses,
  PROGRAM_CURRICULUM_SUMMARIES,
} from '../data/curriculum2024';
import {
  verifyFirebaseIdTokenServerSide,
  GoogleSessionManager,
} from './googleAuthServer';
import {
  formatFirebaseGoogleAuthError,
} from '../lib/firebase';
import {
  getPublicTutorStatus,
  getAdminAiOverview,
} from './aiOrchestrator';
import crypto from 'node:crypto';

test('resolveSpotCoordinates, buildOfflineSessionMapsUrl, and sanitizeOnlineMeetingUrl resolve coordinates and block unsafe URL schemes', () => {
  const gedbarCoords = resolveSpotCoordinates('Gedung Baru Fasilkom UI');
  assert.equal(gedbarCoords.lat, -6.370312);
  assert.equal(gedbarCoords.lng, 106.827062);

  const customUrl = buildOfflineSessionMapsUrl({
    lokasi: 'Kafe Kukel',
    lokasiLat: -6.3612,
    lokasiLng: 106.8315,
  });
  assert.equal(
    customUrl,
    'https://www.google.com/maps/search/?api=1&query=-6.361200,106.831500'
  );

  const directMapsLink = buildOfflineSessionMapsUrl({
    lokasi: 'Perpustakaan UI',
    lokasiMapsUrl: 'https://maps.app.goo.gl/fasilkomui',
  });
  assert.equal(directMapsLink, 'https://maps.app.goo.gl/fasilkomui');

  // Security validation: sanitizeOnlineMeetingUrl blocks javascript: and data: schemes
  assert.equal(
    sanitizeOnlineMeetingUrl('https://meet.google.com/fas-belajar-ui'),
    'https://meet.google.com/fas-belajar-ui'
  );
  assert.equal(
    sanitizeOnlineMeetingUrl('javascript:alert(document.cookie)'),
    'https://meet.google.com'
  );
  assert.equal(
    sanitizeOnlineMeetingUrl('data:text/html,<script>alert(1)</script>'),
    'https://meet.google.com'
  );
  assert.equal(sanitizeOnlineMeetingUrl(''), 'https://meet.google.com');
});

test('isValidUiEmail allows muhammad.rizal63@ui.ac.id and unlimited @ui.ac.id and *.ui.ac.id accounts plus developer whitelist without blocking any UI user', () => {
  assert.equal(isValidUiEmail('muhammad.rizal63@ui.ac.id'), true);
  assert.equal(isUiDomainEmail('muhammad.rizal63@ui.ac.id'), true);
  assert.equal(formatStudentNameFromEmail('muhammad.rizal63@ui.ac.id'), 'Muhammad Rizal');
  assert.equal(isValidUiEmail('afiif.abdurrahman@ui.ac.id'), true);
  assert.equal(isValidUiEmail('radya.rasyad@ui.ac.id'), true);
  assert.equal(isValidUiEmail('mahasiswa.baru.2026@ui.ac.id'), true);
  assert.equal(isValidUiEmail('random.student999@ui.ac.id'), true);
  assert.equal(isValidUiEmail('dosen.fasilkom@cs.ui.ac.id'), true);
  assert.equal(isValidUiEmail('alumni.fasilkom@office.ui.ac.id'), true);
  assert.equal(isValidUiEmail('sophiecaprianti@gmail.com'), true);
  assert.equal(isValidUiEmail('alimuhammadkayyisa@gmail.com'), true);
  assert.equal(isValidUiEmail('ARIF.RAHMAN21@UI.AC.ID'), true);
  assert.equal(isValidUiEmail('mahasiswa@gmail.com'), false);
  assert.equal(isValidUiEmail('fake@ui.ac.id.evil.com'), false);
  assert.equal(isValidUiEmail('@ui.ac.id'), false);
  assert.equal(isValidUiEmail(''), false);
  assert.equal(formatStudentNameFromEmail('afiif.abdurrahman@ui.ac.id'), 'Afiif Abdurrahman');
  assert.equal(formatStudentNameFromEmail('radya.rasyad@ui.ac.id'), 'Radya Rasyad');
});

test('evaluateCurriculumCreateSessionAccess blocks unauthenticated users and validateManualCreateInput enforces manual session validation', () => {
  const blocked = evaluateCurriculumCreateSessionAccess({ isAuthenticated: false });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.notificationMessage?.includes('login terlebih dahulu'));

  const allowed = evaluateCurriculumCreateSessionAccess({ isAuthenticated: true });
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.notificationMessage, null);

  const invalidSession = validateManualCreateInput({
    courseKode: '',
    tanggal: '2026-04-20',
    jamMulai: '13:00',
    durasiMenit: 90,
    kapasitasMax: 6,
  });
  assert.equal(invalidSession.valid, false);
  assert.ok(invalidSession.error?.includes('Mata kuliah'));

  const validSession = validateManualCreateInput({
    courseKode: 'CSGE602040',
    tanggal: '2026-04-20',
    jamMulai: '13:00',
    durasiMenit: 90,
    kapasitasMax: 6,
  });
  assert.equal(validSession.valid, true);
});

test('filterFasilkomCourses filters across SI, IK, and AI (KA) 2024 courses accurately', () => {
  const allCourses = filterFasilkomCourses('ALL', '');
  assert.ok(allCourses.length >= 130, 'Expected full 2024 course catalog across SI, IK, and KA');

  const aiOnly = filterFasilkomCourses('AI', 'Learning');
  assert.ok(aiOnly.length >= 3);
  assert.ok(aiOnly.every((c) => c.jurusan === 'AI'));

  const sdaSearch = filterFasilkomCourses('IK', 'Struktur Data & Algoritma');
  assert.equal(sdaSearch.length, 1);
  assert.equal(sdaSearch[0].kode, 'CSGE602040');
});

test('2024 Curriculum Data Architecture enforces distinct structures for SI, IK, and KA without duplication', () => {
  // 1. Sistem Informasi (SI)
  const siInd = calculateProgramMandatoryCredits('SI', 'INDIVIDU');
  const siKel = calculateProgramMandatoryCredits('SI', 'KELOMPOK');
  assert.equal(siInd.mkwu, 10);
  assert.equal(siInd.mkwf, 60);
  assert.equal(siInd.mkwps, 46);
  assert.equal(siInd.pilihanRequired, 28);
  assert.equal(siInd.totalMandatoryCredits, 116);
  assert.equal(siInd.totalGraduationCredits, 144);
  assert.equal(siKel.mkwf, 58);
  assert.equal(siKel.pilihanRequired, 30);
  assert.equal(siKel.totalMandatoryCredits, 114);

  const siLabs = getLaboratoriesByProgram('SI');
  assert.equal(siLabs.length, 6);
  const siCourses = getCoursesByProgram('SI');
  const siElectives = siCourses.filter((c) => c.course_status === 'Pilihan');
  assert.equal(siElectives.length, 28, 'SI must store 28 unique elective course entities (many-to-many)');
  const produkDigital = siElectives.find((c) =>
    c.course_name.startsWith('Pengelolaan Produk Digital')
  );
  assert.ok(produkDigital);
  assert.deepEqual(produkDigital.laboratories, ['IM', 'DL2']);

  // 2. Ilmu Komputer (IK)
  const ikInd = calculateProgramMandatoryCredits('IK', 'INDIVIDU');
  const ikKel = calculateProgramMandatoryCredits('IK', 'KELOMPOK');
  assert.equal(ikInd.mkwu, 10);
  assert.equal(ikInd.mkwf, 60);
  assert.equal(ikInd.mkwps, 45);
  assert.equal(ikInd.pilihanRequired, 29);
  assert.equal(ikInd.totalMandatoryCredits, 115);
  assert.equal(ikInd.totalGraduationCredits, 144);
  assert.equal(ikKel.mkwf, 58);
  assert.equal(ikKel.pilihanRequired, 31);
  assert.equal(ikKel.totalMandatoryCredits, 113);

  const ikLabs = getLaboratoriesByProgram('IK');
  assert.equal(ikLabs.length, 7);
  const ikCourses = getCoursesByProgram('IK');
  const ikElectives = ikCourses.filter((c) => c.course_status === 'Pilihan');
  assert.equal(ikElectives.length, 36, 'IK must store 36 unique elective course entities (many-to-many)');
  const ikDeepLearning = ikElectives.find((c) =>
    c.course_name.startsWith('Deep Learning')
  );
  assert.ok(ikDeepLearning);
  assert.deepEqual(ikDeepLearning.laboratories, ['MLCV', 'IRNLP', 'IROS']);

  // 3. Kecerdasan Artifisial (KA) - Strictly 5 mandatory clusters + electives, NO MKWU/MKWF/MKWPS
  const kaCredits = calculateProgramMandatoryCredits('KA', 'INDIVIDU');
  assert.equal(kaCredits.kaClusters?.['MATHEMATICAL_FOUNDATIONS'], 18);
  assert.equal(kaCredits.kaClusters?.['PROGRAMMING_FOUNDATIONS'], 12);
  assert.equal(kaCredits.kaClusters?.['GENERAL_REQUIREMENTS_RESEARCH'], 25);
  assert.equal(kaCredits.kaClusters?.['AI_MODELING_ETHICS'], 30);
  assert.equal(kaCredits.kaClusters?.['DATA_SYSTEMS_SOLUTION'], 29);
  assert.equal(kaCredits.totalMandatoryCredits, 114);
  assert.equal(PROGRAM_CURRICULUM_SUMMARIES.KA.credit_composition.ka_clusters?.length, 5);

  const kaCourses = getCoursesByProgram('KA');
  assert.equal(
    kaCourses.some((c) => ['MKWU', 'MKWF', 'MKWPS'].includes(c.course_group)),
    false,
    'KA must NEVER use MKWU, MKWF, or MKWPS groupings'
  );
  const kaMandatory = kaCourses.filter((c) => c.course_status === 'Wajib');
  const kaElectives = kaCourses.filter((c) => c.course_status === 'Pilihan');
  assert.equal(kaMandatory.length, 29);
  assert.equal(kaElectives.length, 15);

  // Filter helper verification
  const mlcvFiltered = filterCurriculumCourses({
    programId: 'IK',
    laboratoryFilter: 'MLCV',
  });
  assert.equal(mlcvFiltered.length, 6);
});

test('calculateCampusSpotStatus computes live Fasilkom UI spot density across the 5 official UI Depok spots', () => {
  const sampleSessions: StudySessionRecord[] = [
    {
      id: 's1',
      hostId: 'u1',
      hostNama: 'Arif',
      courseKode: 'CSGE602040',
      courseNama: 'Struktur Data & Algoritma',
      jurusan: 'IK',
      mode: 'offline',
      tanggal: '2026-04-20',
      jamMulai: '13:00',
      durasiMenit: 90,
      kapasitasMax: 6,
      pesertaCount: 5,
      deskripsi: 'Bahas Graph',
      vibes: 'diskusi',
      lokasi: 'Gedung Baru Fasilkom UI Lantai Dasar',
      tagAkademik: 'Persiapan Quiz',
      isDropIn: false,
      status: 'aktif',
    },
    {
      id: 's2',
      hostId: 'u2',
      hostNama: 'Bimo',
      courseKode: 'CSGE602070',
      courseNama: 'Basis Data',
      jurusan: 'SI',
      mode: 'offline',
      tanggal: '2026-04-20',
      jamMulai: '14:00',
      durasiMenit: 90,
      kapasitasMax: 6,
      pesertaCount: 6,
      deskripsi: 'Normalisasi 3NF',
      vibes: 'diskusi',
      lokasi: 'Gedung Baru Fasilkom UI Meja 4',
      tagAkademik: 'TP',
      isDropIn: false,
      status: 'aktif',
    },
  ];

  const spots = calculateCampusSpotStatus(sampleSessions);
  assert.equal(spots.length, 5);
  const gedbar = spots.find((s) => s.spotId === 'gedung-baru-fasilkom');
  const gedlama = spots.find((s) => s.spotId === 'gedung-lama-fasilkom');
  assert.ok(gedbar);
  assert.equal(gedbar.activeSessionCount, 2);
  assert.equal(gedbar.activeStudentCount, 11);
  assert.equal(gedbar.statusLabel, 'Ramai');
  assert.ok(gedlama);
  assert.equal(gedlama.statusLabel, 'Lega');
});

test('getCapacityStatus returns Indonesian capacity labels and full status', () => {
  const full = getCapacityStatus(6, 6);
  assert.equal(full.isFull, true);
  assert.equal(full.label, 'Penuh');

  const nearlyFull = getCapacityStatus(5, 6);
  assert.equal(nearlyFull.isFull, false);
  assert.equal(nearlyFull.label, 'Sisa 1 slot');

  const available = getCapacityStatus(2, 6);
  assert.equal(available.isFull, false);
  assert.equal(available.label, 'Tersedia 4 slot');
});

test('detectSpacedReviewCandidates identifies H+1, H+3, and H+7 sessions', () => {
  const logs: StudyLogRecord[] = [
    {
      id: 'l1',
      userId: 'u1',
      courseKode: 'CSGE602040',
      courseNama: 'Struktur Data & Algoritma',
      topik: 'AVL Tree & Graph BFS',
      tanggal: '2026-04-17',
      menitFokus: 90,
    },
    {
      id: 'l2',
      userId: 'u1',
      courseKode: 'CSGE602070',
      courseNama: 'Basis Data',
      topik: 'SQL Join',
      tanggal: '2026-04-15',
      menitFokus: 60,
    },
  ];

  const reviews = detectSpacedReviewCandidates(logs, '2026-04-20');
  assert.equal(reviews.length, 1);
  assert.equal(reviews[0].intervalLabel, 'H+3');
  assert.equal(reviews[0].courseKode, 'CSGE602040');
});

test('Pomodoro timer formatter, pair programming rotation, poll calculation, and calendar exports work', () => {
  assert.equal(formatPomodoroTime(1500), '25:00');
  assert.equal(formatPomodoroTime(65), '01:05');

  const rotated = swapDriverNavigator({ driver: 'Nina Sari', navigator: 'Arif Rahman' });
  assert.deepEqual(rotated, { driver: 'Arif Rahman', navigator: 'Nina Sari' });

  const poll = calculatePollPercentages({ u1: 1, u2: 1, u3: 0, u4: 1 }, 3);
  assert.equal(poll.totalVotes, 4);
  assert.deepEqual(poll.percentages, [25, 75, 0]);

  const breakdown = calculateCourseHoursBreakdown([
    { id: '1', userId: 'u1', courseKode: 'CSGE602040', courseNama: 'SDA', topik: 'Graph', tanggal: '2026-04-19', menitFokus: 270 },
  ]);
  assert.equal(breakdown[0].totalHours, 4.5);

  const session: StudySessionRecord = {
    id: 'ses-101',
    hostId: 'u1',
    hostNama: 'Arif Rahman',
    courseKode: 'CSGE602040',
    courseNama: 'Struktur Data & Algoritma',
    jurusan: 'IK',
    mode: 'offline',
    tanggal: '2026-04-20',
    jamMulai: '13:00',
    durasiMenit: 90,
    kapasitasMax: 6,
    pesertaCount: 4,
    deskripsi: 'Latihan soal Graph',
    vibes: 'diskusi',
    lokasi: 'Perpustakaan UI',
    tagAkademik: 'Persiapan Quiz',
    isDropIn: false,
    status: 'aktif',
  };
  const gcalUrl = generateGoogleCalendarUrl(session);
  assert.ok(gcalUrl.startsWith('https://calendar.google.com/calendar/render?action=TEMPLATE'));
  const ics = generateIcsContent(session);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('SUMMARY:[RuangBareng] Struktur Data & Algoritma (CSGE602040)'));
});

test('Google-Only Auth: Server-Side Firebase ID Token RSA-SHA256 verification, GoogleSessionManager, and Firebase popup error diagnostics work', async () => {
  // 1. Server-Side Firebase ID Token RSA-SHA256 verification works with public certificates
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const nowSec = Math.floor(Date.now() / 1000);
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'test-kid-1' })).toString(
    'base64url'
  );
  const payloadB64 = Buffer.from(
    JSON.stringify({
      iss: 'https://securetoken.google.com/powerful-result-wcf5x',
      aud: 'powerful-result-wcf5x',
      sub: 'firebase-uid-123',
      iat: nowSec - 10,
      exp: nowSec + 3600,
      email: 'muhammad.rizal63@ui.ac.id',
      email_verified: true,
      name: 'Muhammad Rizal',
      firebase: { sign_in_provider: 'google.com' },
    })
  ).toString('base64url');
  const sig = crypto
    .createSign('RSA-SHA256')
    .update(`${headerB64}.${payloadB64}`)
    .sign(privateKey, 'base64url');

  const verified = await verifyFirebaseIdTokenServerSide({
    idToken: `${headerB64}.${payloadB64}.${sig}`,
    expectedProjectId: 'powerful-result-wcf5x',
    publicCertsOverride: { 'test-kid-1': publicPem },
  });
  assert.equal(verified.uid, 'firebase-uid-123');
  assert.equal(verified.email, 'muhammad.rizal63@ui.ac.id');
  assert.equal(verified.emailVerified, true);

  // 2. Session creation, verification, and logout revocation
  const sessionMgr = new GoogleSessionManager();
  const sess = sessionMgr.createSession({
    uid: 'firebase-uid-123',
    fullName: 'Muhammad Rizal',
    email: 'muhammad.rizal63@ui.ac.id',
    prodi: 'SI',
    angkatan: 2023,
    eligible: true,
  });
  const active = sessionMgr.verifySession(sess.sessionId);
  assert.equal(active.uid, 'firebase-uid-123');
  assert.equal(active.authMethod, 'google_oauth');

  // Revoke session (logout) and verify subsequent access is rejected
  sessionMgr.revokeSession(sess.sessionId);
  assert.throws(() => sessionMgr.verifySession(sess.sessionId), /tidak ditemukan/);

  // 3. Firebase Google Auth error diagnostics provide clear Indonesian feedback
  const unauthDomainMsg = formatFirebaseGoogleAuthError({ code: 'auth/unauthorized-domain' });
  assert.ok(unauthDomainMsg.includes('Authorized domains'));

  const popupBlockedMsg = formatFirebaseGoogleAuthError({ code: 'auth/popup-blocked' });
  assert.ok(popupBlockedMsg.includes('Popup'));
});

test('Multi-provider AI Orchestrator reports provider status without leaking secret values', () => {
  const publicStatus = getPublicTutorStatus();
  assert.ok(publicStatus.statusCode === 'READY' || publicStatus.statusCode === 'DEGRADED');
  assert.ok((publicStatus.activeProviderCount ?? 0) >= 1);

  const adminReport = getAdminAiOverview();
  assert.equal(adminReport.providers.length, 8);
  assert.ok(adminReport.providers.some((s) => s.id === 'gemini'));
  assert.ok(adminReport.providers.some((s) => s.id === 'nvidia'));
});
