import { FASILKOM_COURSES, FASILKOM_CAMPUS_SPOTS, type CourseItem, type JurusanCode } from '../data/courses.ts';
import { isEmailStringSufficientForAuth, isUiEmailSyntaxOnly } from '../data/allowedEmails.ts';

export type SessionMode = 'online' | 'offline';
export type SessionVibe = 'lagu' | 'mute' | 'diskusi';
export type AcademicTag = 'Persiapan Quiz' | 'Praktikum' | 'TP' | 'UTS/UAS' | 'Review Materi';
export type SessionStatus = 'aktif' | 'selesai' | 'dibatalkan';
export type PairRole = 'driver' | 'navigator' | null;

export interface StudySessionRecord {
  id: string;
  hostId: string;
  hostNama: string;
  courseKode: string;
  courseNama: string;
  jurusan: JurusanCode;
  mode: SessionMode;
  tanggal: string; // YYYY-MM-DD
  jamMulai: string; // HH:mm
  durasiMenit: number;
  kapasitasMax: number;
  pesertaCount: number;
  pesertaIds?: string[];
  deskripsi: string;
  vibes: SessionVibe;
  lokasi: string;
  lokasiLat?: number;
  lokasiLng?: number;
  lokasiMapsUrl?: string;
  tagAkademik: AcademicTag;
  isDropIn: boolean;
  status: SessionStatus;
}

export interface StudyLogRecord {
  id: string;
  userId: string;
  courseKode: string;
  courseNama: string;
  topik: string;
  tanggal: string; // YYYY-MM-DD
  menitFokus: number;
}

export interface SpotDensityInfo {
  spotId: string;
  nama: string;
  gedung: string;
  lat: number;
  lng: number;
  activeSessionCount: number;
  activeStudentCount: number;
  statusLabel: 'Lega' | 'Tenang' | 'Ramai';
  badgeType: 'success' | 'primary' | 'warning';
}

export interface SpacedReviewItem {
  logId: string;
  courseKode: string;
  courseNama: string;
  topik: string;
  tanggalBelajar: string;
  daysAgo: number;
  intervalLabel: 'H+1' | 'H+3' | 'H+7';
}

/**
 * 1. Security Invariant: An unverified email string is NEVER sufficient for authentication.
 * Always returns false unless verified through backend CAS SSO UI ticket validation.
 */
export function isValidUiEmail(email: string): boolean {
  return isEmailStringSufficientForAuth(email);
}

export { isUiEmailSyntaxOnly };

/**
 * 2. Filter Courses by Jurusan and Search Query
 */
export function filterFasilkomCourses(
  jurusan: 'ALL' | JurusanCode,
  query: string,
  courses: CourseItem[] = FASILKOM_COURSES
): CourseItem[] {
  const normalizedQuery = query.trim().toLowerCase();
  const seen = new Set<string>();
  const results: CourseItem[] = [];

  for (const c of courses) {
    if (jurusan !== 'ALL' && c.jurusan !== jurusan) continue;
    const matchText = `${c.kode} ${c.nama} ${c.jurusanLabel}`.toLowerCase();
    if (normalizedQuery && !matchText.includes(normalizedQuery)) continue;

    // Deduplicate common faculty courses when viewing ALL
    const dedupKey = jurusan === 'ALL' ? `${c.kode}-${c.nama}` : c.id;
    if (!seen.has(dedupKey)) {
      seen.add(dedupKey);
      results.push(c);
    }
  }
  return results;
}

/**
 * 3. Calculate Live Campus Spot Crowd Status from Active Offline Sessions
 */
export function calculateCampusSpotStatus(sessions: StudySessionRecord[]): SpotDensityInfo[] {
  const activeOffline = sessions.filter((s) => s.status === 'aktif' && s.mode === 'offline');

  return FASILKOM_CAMPUS_SPOTS.map((spot) => {
    const matching = activeOffline.filter((s) => {
      const loc = s.lokasi.toLowerCase();
      if (spot.id === 'gedbarbar') {
        return loc.includes('gedbarbar') || loc.includes('gedung baru-baru');
      }
      if (spot.id === 'gedbar') {
        return (loc.includes('gedbar') && !loc.includes('gedbarbar')) || loc.includes('gedung baru');
      }
      if (spot.id === 'gedlam') {
        return loc.includes('gedlam') || loc.includes('perpus') || loc.includes('gedung lama');
      }
      if (spot.id === 'kantin') {
        return loc.includes('kantin') || loc.includes('balgebun');
      }
      return false;
    });

    const activeSessionCount = matching.length;
    const activeStudentCount = matching.reduce((acc, s) => acc + s.pesertaCount, 0);

    let statusLabel: 'Lega' | 'Tenang' | 'Ramai' = 'Lega';
    let badgeType: 'success' | 'primary' | 'warning' = 'success';

    if (spot.id === 'gedlam' && activeSessionCount <= 2) {
      statusLabel = activeSessionCount === 0 ? 'Tenang' : 'Tenang';
      badgeType = 'primary';
    } else if (activeSessionCount >= 3 || activeStudentCount >= 10) {
      statusLabel = 'Ramai';
      badgeType = 'warning';
    } else if (activeSessionCount >= 2) {
      statusLabel = 'Tenang';
      badgeType = 'primary';
    } else {
      statusLabel = 'Lega';
      badgeType = 'success';
    }

    return {
      spotId: spot.id,
      nama: spot.nama,
      gedung: spot.gedung,
      lat: spot.lat,
      lng: spot.lng,
      activeSessionCount,
      activeStudentCount,
      statusLabel,
      badgeType,
    };
  });
}

/**
 * 4. Calculate Session Capacity Badge & Join Eligibility
 */
export function getCapacityStatus(pesertaCount: number, kapasitasMax: number): {
  isFull: boolean;
  remainingSlots: number;
  label: string;
  badgeVariant: 'success' | 'warning' | 'danger';
} {
  const remaining = Math.max(0, kapasitasMax - pesertaCount);
  if (remaining === 0) {
    return {
      isFull: true,
      remainingSlots: 0,
      label: 'Penuh',
      badgeVariant: 'danger',
    };
  }
  if (remaining <= 2) {
    return {
      isFull: false,
      remainingSlots: remaining,
      label: `Sisa ${remaining} slot`,
      badgeVariant: 'warning',
    };
  }
  return {
    isFull: false,
    remainingSlots: remaining,
    label: `Tersedia ${remaining} slot`,
    badgeVariant: 'success',
  };
}

/**
 * 5. Detect Spaced Repetition Review Candidates (H+1, H+3, H+7)
 */
export function detectSpacedReviewCandidates(
  logs: StudyLogRecord[],
  referenceDateStr: string
): SpacedReviewItem[] {
  const refTime = new Date(`${referenceDateStr}T00:00:00Z`).getTime();
  if (Number.isNaN(refTime)) return [];

  const candidates: SpacedReviewItem[] = [];
  for (const log of logs) {
    const logTime = new Date(`${log.tanggal}T00:00:00Z`).getTime();
    if (Number.isNaN(logTime)) continue;

    const diffDays = Math.round((refTime - logTime) / (1000 * 60 * 60 * 24));
    if (diffDays === 1 || diffDays === 3 || diffDays === 7) {
      candidates.push({
        logId: log.id,
        courseKode: log.courseKode,
        courseNama: log.courseNama,
        topik: log.topik,
        tanggalBelajar: log.tanggal,
        daysAgo: diffDays,
        intervalLabel: `H+${diffDays}` as 'H+1' | 'H+3' | 'H+7',
      });
    }
  }
  return candidates;
}

/**
 * 6. Pomodoro Timer Formatting & Pair Programming Role Rotation
 */
export function formatPomodoroTime(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function swapDriverNavigator(current: { driver: string; navigator: string }): {
  driver: string;
  navigator: string;
} {
  return {
    driver: current.navigator,
    navigator: current.driver,
  };
}

/**
 * 7. Concept Poll Live Vote Percentage Calculation
 */
export function calculatePollPercentages(
  votesByUser: Record<string, number>,
  optionCount: number
): { counts: number[]; percentages: number[]; totalVotes: number } {
  const counts = Array.from({ length: optionCount }, () => 0);
  const values = Object.values(votesByUser);
  for (const choiceIdx of values) {
    if (choiceIdx >= 0 && choiceIdx < optionCount) {
      counts[choiceIdx] += 1;
    }
  }
  const totalVotes = counts.reduce((a, b) => a + b, 0);
  const percentages = counts.map((count) =>
    totalVotes === 0 ? 0 : Math.round((count / totalVotes) * 100)
  );
  return { counts, percentages, totalVotes };
}

/**
 * 8. Weekly Course Study Hours Breakdown & 14-Day Consistency Heatmap
 */
export function calculateCourseHoursBreakdown(logs: StudyLogRecord[]): Array<{
  courseKode: string;
  courseNama: string;
  totalMinutes: number;
  totalHours: number;
  percentageOfMax: number;
}> {
  const byCourse = new Map<string, { courseKode: string; courseNama: string; totalMinutes: number }>();

  for (const log of logs) {
    const existing = byCourse.get(log.courseKode);
    if (existing) {
      existing.totalMinutes += log.menitFokus;
    } else {
      byCourse.set(log.courseKode, {
        courseKode: log.courseKode,
        courseNama: log.courseNama,
        totalMinutes: log.menitFokus,
      });
    }
  }

  const list = Array.from(byCourse.values()).sort((a, b) => b.totalMinutes - a.totalMinutes);
  const maxMinutes = list.length > 0 ? Math.max(...list.map((i) => i.totalMinutes), 60) : 60;

  return list.map((item) => ({
    courseKode: item.courseKode,
    courseNama: item.courseNama,
    totalMinutes: item.totalMinutes,
    totalHours: Number((item.totalMinutes / 60).toFixed(1)),
    percentageOfMax: Math.min(100, Math.round((item.totalMinutes / maxMinutes) * 100)),
  }));
}

/**
 * 9. Generate Google Calendar Event URL & RFC 5545 .ics Payload
 */
export function buildSessionIsoTimes(tanggal: string, jamMulai: string, durasiMenit: number): {
  startIso: string;
  endIso: string;
  compactStart: string;
  compactEnd: string;
} {
  const cleanHour = jamMulai.replace(' WIB', '').trim();
  const [hh = '13', mm = '00'] = cleanHour.split(':');
  // Use Asia/Jakarta (+07:00)
  const startDate = new Date(`${tanggal}T${hh.padStart(2, '0')}:${mm.padStart(2, '0')}:00+07:00`);
  const validStart = Number.isNaN(startDate.getTime()) ? new Date() : startDate;
  const endDate = new Date(validStart.getTime() + durasiMenit * 60 * 1000);

  const toCompactUtc = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

  return {
    startIso: validStart.toISOString(),
    endIso: endDate.toISOString(),
    compactStart: toCompactUtc(validStart),
    compactEnd: toCompactUtc(endDate),
  };
}

export function generateGoogleCalendarUrl(session: StudySessionRecord): string {
  const { compactStart, compactEnd } = buildSessionIsoTimes(
    session.tanggal,
    session.jamMulai,
    session.durasiMenit
  );
  const title = encodeURIComponent(`[RuangBareng Fasilkom UI] ${session.courseNama} (${session.courseKode})`);
  const details = encodeURIComponent(
    `${session.deskripsi}\nHost: ${session.hostNama}\nTag: ${session.tagAkademik}\nVibes: ${session.vibes}`
  );
  const location = encodeURIComponent(session.lokasi);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${compactStart}/${compactEnd}&details=${details}&location=${location}`;
}

export function generateIcsContent(session: StudySessionRecord): string {
  const { compactStart, compactEnd } = buildSessionIsoTimes(
    session.tanggal,
    session.jamMulai,
    session.durasiMenit
  );
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RuangBareng Fasilkom UI//ID',
    'BEGIN:VEVENT',
    `UID:ruangbareng-${session.id}@ui.ac.id`,
    `DTSTAMP:${compactStart}`,
    `DTSTART:${compactStart}`,
    `DTEND:${compactEnd}`,
    `SUMMARY:[RuangBareng] ${session.courseNama} (${session.courseKode})`,
    `DESCRIPTION:${session.deskripsi.replace(/\n/g, '\\n')} (Host: ${session.hostNama})`,
    `LOCATION:${session.lokasi}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

/**
 * 10. Resolve Offline Campus Spot Coordinates & Google Maps Navigation URL
 */
export function resolveSpotCoordinates(spotLabel: string): { lat: number; lng: number } {
  const normalized = (spotLabel || '').toLowerCase();
  const matched = FASILKOM_CAMPUS_SPOTS.find((spot) => {
    const spotKey = spot.nama.toLowerCase();
    const idKey = spot.id.toLowerCase();
    if (idKey === 'gedbar' && normalized.includes('gedbarbar')) return false;
    return normalized.includes(spotKey) || normalized.includes(idKey);
  });

  if (matched) {
    return { lat: matched.lat, lng: matched.lng };
  }
  // Default Fasilkom UI Depok Campus Center
  return { lat: -6.36462, lng: 106.82868 };
}

export function buildOfflineSessionMapsUrl(session: {
  lokasi: string;
  lokasiLat?: number;
  lokasiLng?: number;
  lokasiMapsUrl?: string;
}): string {
  const customUrl = (session.lokasiMapsUrl || '').trim();
  if (
    customUrl &&
    (customUrl.startsWith('https://www.google.com/maps') ||
      customUrl.startsWith('https://maps.google.com') ||
      customUrl.startsWith('https://maps.app.goo.gl') ||
      customUrl.startsWith('https://goo.gl/maps'))
  ) {
    return customUrl;
  }

  if (
    typeof session.lokasiLat === 'number' &&
    typeof session.lokasiLng === 'number' &&
    !Number.isNaN(session.lokasiLat) &&
    !Number.isNaN(session.lokasiLng)
  ) {
    return `https://www.google.com/maps/search/?api=1&query=${session.lokasiLat.toFixed(6)},${session.lokasiLng.toFixed(6)}`;
  }

  const resolved = resolveSpotCoordinates(session.lokasi);
  return `https://www.google.com/maps/search/?api=1&query=${resolved.lat.toFixed(6)},${resolved.lng.toFixed(6)}`;
}

/**
 * 11. Sanitize Online Meeting URL (Strict HTTP/HTTPS Scheme Validation)
 * Prevents javascript:, data:, or vbscript: URI injection in online session links.
 */
export function sanitizeOnlineMeetingUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return 'https://meet.google.com';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fall through to safe default
  }
  return 'https://meet.google.com';
}

