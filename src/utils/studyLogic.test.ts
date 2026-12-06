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
  type StudySessionRecord,
  type StudyLogRecord,
} from './studyLogic';
import { formatStudentNameFromEmail } from '../data/allowedEmails';

test('resolveSpotCoordinates and buildOfflineSessionMapsUrl resolve campus spots and coordinates accurately', () => {
  const gedbarbarCoords = resolveSpotCoordinates('Gedbarbar Lantai Dasar');
  assert.equal(gedbarbarCoords.lat, -6.36421);
  assert.equal(gedbarbarCoords.lng, 106.82915);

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
    lokasi: 'Perpus UI',
    lokasiMapsUrl: 'https://maps.app.goo.gl/fasilkomui',
  });
  assert.equal(directMapsLink, 'https://maps.app.goo.gl/fasilkomui');
});

test('isValidUiEmail enforces @ui.ac.id domain validation and registered Fasilkom whitelist emails', () => {
  assert.equal(isValidUiEmail('afiif.abdurrahman@ui.ac.id'), true);
  assert.equal(isValidUiEmail('radya.rasyad@ui.ac.id'), true);
  assert.equal(isValidUiEmail('sophiecaprianti@gmail.com'), true);
  assert.equal(isValidUiEmail('ARIF.RAHMAN21@UI.AC.ID'), true);
  assert.equal(isValidUiEmail('mahasiswa@gmail.com'), false);
  assert.equal(isValidUiEmail('fake@ui.ac.id.evil.com'), false);
  assert.equal(isValidUiEmail('@ui.ac.id'), false);
  assert.equal(isValidUiEmail(''), false);
  assert.equal(formatStudentNameFromEmail('afiif.abdurrahman@ui.ac.id'), 'Afiif Abdurrahman');
  assert.equal(formatStudentNameFromEmail('radya.rasyad@ui.ac.id'), 'Radya Rasyad');
});

test('filterFasilkomCourses filters across SI, IK, and AI courses accurately', () => {
  const allCourses = filterFasilkomCourses('ALL', '');
  assert.ok(allCourses.length >= 45, 'Expected comprehensive course catalog across 3 majors');

  const aiOnly = filterFasilkomCourses('AI', 'Pembelajaran');
  assert.ok(aiOnly.length >= 3);
  assert.ok(aiOnly.every((c) => c.jurusan === 'AI'));

  const sdaSearch = filterFasilkomCourses('IK', 'Struktur Data');
  assert.equal(sdaSearch.length, 1);
  assert.equal(sdaSearch[0].kode, 'CSGE602040');
});

test('calculateCampusSpotStatus computes live Fasilkom UI spot density', () => {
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
      lokasi: 'Gedbarbar Lantai Dasar',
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
      lokasi: 'Gedbarbar Meja 4',
      tagAkademik: 'TP',
      isDropIn: false,
      status: 'aktif',
    },
  ];

  const spots = calculateCampusSpotStatus(sampleSessions);
  const gedbarbar = spots.find((s) => s.spotId === 'gedbarbar');
  const gedbar = spots.find((s) => s.spotId === 'gedbar');
  assert.ok(gedbarbar);
  assert.equal(gedbarbar.activeSessionCount, 2);
  assert.equal(gedbarbar.activeStudentCount, 11);
  assert.equal(gedbarbar.statusLabel, 'Ramai');
  assert.ok(gedbar);
  assert.equal(gedbar.statusLabel, 'Lega');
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
    lokasi: 'Perpustakaan Fasilkom Lt. 2',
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
