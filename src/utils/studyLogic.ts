import { FASILKOM_COURSES, FASILKOM_CAMPUS_SPOTS, type CourseItem, type JurusanCode } from '../data/courses.ts';
import { isEmailStringSufficientForAuth, isUiEmailSyntaxOnly } from '../data/allowedEmails.ts';

export type SessionMode = 'online' | 'offline';
export type SessionVibe = 'lagu' | 'mute' | 'diskusi';
export type AcademicTag = 'Persiapan Quiz' | 'Praktikum' | 'TP' | 'UTS/UAS' | 'Review Materi';
export type SessionStatus = 'aktif' | 'selesai' | 'dibatalkan';
export type PairRole = 'driver' | 'navigator' | null;

export type SharedMaterialCategory =
  | 'pdf'
  | 'docs'
  | 'slide'
  | 'spreadsheet'
  | 'image'
  | 'code'
  | 'archive'
  | 'scele'
  | 'github'
  | 'youtube'
  | 'gdocs'
  | 'other';

export interface SharedMaterialRecord {
  id: string;
  sessionId?: string;
  type: 'file' | 'link';
  category: SharedMaterialCategory;
  title: string;
  uploaderId: string;
  uploaderName: string;
  createdAt: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  externalUrl?: string;
  downloadUrl?: string;
  base64Data?: string;
  extractedText?: string;
}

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

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const INDONESIAN_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/**
 * 1. Security Invariant: An unverified email string is NEVER sufficient for authentication.
 */
export function isValidUiEmail(email: string): boolean {
  return isEmailStringSufficientForAuth(email);
}

export { isUiEmailSyntaxOnly };

/**
 * Curriculum Create Session Access Guard:
 * Unauthenticated visitors browsing /kurikulum are NEVER allowed to trigger session creation.
 */
export function evaluateCurriculumCreateSessionAccess(params: {
  isAuthenticated: boolean;
}): {
  allowed: boolean;
  notificationMessage: string | null;
} {
  if (!params.isAuthenticated) {
    return {
      allowed: false,
      notificationMessage: 'Anda harus login terlebih dahulu untuk membuat sesi belajar.',
    };
  }
  return {
    allowed: true,
    notificationMessage: null,
  };
}

/**
 * Validate manual session creation input (Pure validation helper)
 */
export function validateManualCreateInput(input: {
  durasiMenit: number;
  kapasitasMax: number;
  courseKode: string;
  tanggal: string;
  jamMulai: string;
}): { valid: boolean; error?: string } {
  if (!input.courseKode || !input.courseKode.trim()) {
    return { valid: false, error: 'Mata kuliah wajib dipilih.' };
  }
  if (input.durasiMenit < 30 || input.durasiMenit > 240) {
    return { valid: false, error: 'Durasi sesi belajar harus antara 30 hingga 240 menit.' };
  }
  if (input.kapasitasMax < 2 || input.kapasitasMax > 20) {
    return { valid: false, error: 'Kapasitas peserta harus antara 2 hingga 20 orang.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.tanggal)) {
    return { valid: false, error: 'Format tanggal sesi tidak valid (YYYY-MM-DD).' };
  }
  if (!/^\d{2}:\d{2}/.test(input.jamMulai)) {
    return { valid: false, error: 'Format jam mulai sesi tidak valid (HH:mm).' };
  }
  return { valid: true };
}

/**
 * Current WIB Date and Month Helpers
 */
export function getTodayWibDateString(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getCurrentWibYearMonth(): { year: number; monthZeroIndexed: number } {
  const todayStr = getTodayWibDateString();
  const [yStr, mStr] = todayStr.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthZeroIndexed = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  return { year, monthZeroIndexed };
}

export function formatIndonesianDate(dateStr: string, includeWeekday = false): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return dateStr || '';
  }
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const day = Number(dStr);
  const monthName = INDONESIAN_MONTHS[monthIdx] || mStr;

  if (!includeWeekday) {
    return `${day} ${monthName} ${year}`;
  }

  const dt = new Date(`${dateStr}T00:00:00+07:00`);
  const weekday = Number.isNaN(dt.getTime()) ? '' : `${INDONESIAN_DAYS[dt.getDay()]}, `;
  return `${weekday}${day} ${monthName} ${year}`;
}

export function buildCalendarDaysGrid(
  year: number,
  monthZeroIndexed: number,
  sessions: StudySessionRecord[]
): Array<{
  key: string;
  dayNumber: number | null;
  dateStr: string | null;
  sessionCount: number;
}> {
  const firstDayOfMonth = new Date(Date.UTC(year, monthZeroIndexed, 1));
  // Monday-first grid (0 = Monday ... 6 = Sunday)
  const jsDay = firstDayOfMonth.getUTCDay(); // 0=Sun..6=Sat
  const leadingEmptyDays = (jsDay + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthZeroIndexed + 1, 0)).getUTCDate();

  const activeByDate = new Map<string, number>();
  for (const s of sessions) {
    if (s.status !== 'aktif') continue;
    activeByDate.set(s.tanggal, (activeByDate.get(s.tanggal) || 0) + 1);
  }

  const cells: Array<{
    key: string;
    dayNumber: number | null;
    dateStr: string | null;
    sessionCount: number;
  }> = [];

  for (let i = 0; i < leadingEmptyDays; i++) {
    cells.push({
      key: `empty-${year}-${monthZeroIndexed}-${i}`,
      dayNumber: null,
      dateStr: null,
      sessionCount: 0,
    });
  }

  const mm = String(monthZeroIndexed + 1).padStart(2, '0');
  for (let day = 1; day <= daysInMonth; day++) {
    const dd = String(day).padStart(2, '0');
    const dateStr = `${year}-${mm}-${dd}`;
    cells.push({
      key: `day-${dateStr}`,
      dayNumber: day,
      dateStr,
      sessionCount: activeByDate.get(dateStr) || 0,
    });
  }

  return cells;
}

export function buildHeatmap14Days(
  logs: StudyLogRecord[],
  referenceDateStr: string
): Array<{
  dateStr: string;
  totalMinutes: number;
  intensity: 0 | 1 | 2 | 3;
}> {
  const baseDate = new Date(`${referenceDateStr}T00:00:00Z`);
  const validBase = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;

  const minutesByDate = new Map<string, number>();
  for (const log of logs) {
    minutesByDate.set(log.tanggal, (minutesByDate.get(log.tanggal) || 0) + log.menitFokus);
  }

  const cells: Array<{
    dateStr: string;
    totalMinutes: number;
    intensity: 0 | 1 | 2 | 3;
  }> = [];

  for (let offset = 13; offset >= 0; offset--) {
    const d = new Date(validBase.getTime() - offset * 24 * 60 * 60 * 1000);
    const dateStr = d.toISOString().slice(0, 10);
    const totalMinutes = minutesByDate.get(dateStr) || 0;
    let intensity: 0 | 1 | 2 | 3 = 0;
    if (totalMinutes >= 120) intensity = 3;
    else if (totalMinutes >= 60) intensity = 2;
    else if (totalMinutes > 0) intensity = 1;
    cells.push({ dateStr, totalMinutes, intensity });
  }

  return cells;
}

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

    const dedupKey = jurusan === 'ALL' ? `${c.kode}-${c.nama}` : c.id;
    if (!seen.has(dedupKey)) {
      seen.add(dedupKey);
      results.push(c);
    }
  }
  return results;
}

/**
 * Match a session's offline location against one of the 5 canonical campus spots
 */
export function matchesCampusSpot(lokasi: string, spotId: string): boolean {
  const loc = (lokasi || '').toLowerCase();
  switch (spotId) {
    case 'gedung-baru-fasilkom':
    case 'gedbar':
      return (
        (loc.includes('gedbar') && !loc.includes('gedbarbar')) ||
        loc.includes('gedung baru')
      );
    case 'gedung-lama-fasilkom':
    case 'gedlam':
      return loc.includes('gedlam') || loc.includes('gedung lama');
    case 'perpustakaan-ui':
      return (
        loc.includes('perpustakaan ui') ||
        loc.includes('perpus ui') ||
        loc.includes('crystal of knowledge') ||
        (loc.includes('perpus') && !loc.includes('gedlam'))
      );
    case 'kylau-common-space':
      return loc.includes('kylau');
    case 'pndar-all-day':
      return loc.includes('pndar');
    default:
      return loc.includes(spotId.toLowerCase());
  }
}

/**
 * 3. Calculate Live Campus Spot Crowd Status from Active Offline Sessions
 */
export function calculateCampusSpotStatus(sessions: StudySessionRecord[]): SpotDensityInfo[] {
  const activeOffline = sessions.filter((s) => s.status === 'aktif' && s.mode === 'offline');

  return FASILKOM_CAMPUS_SPOTS.map((spot) => {
    const matching = activeOffline.filter((s) => matchesCampusSpot(s.lokasi, spot.id));

    const activeSessionCount = matching.length;
    const activeStudentCount = matching.reduce((acc, s) => acc + s.pesertaCount, 0);

    let statusLabel: 'Lega' | 'Tenang' | 'Ramai' = 'Lega';
    let badgeType: 'success' | 'primary' | 'warning' = 'success';

    if (
      (spot.id === 'gedung-lama-fasilkom' || spot.id === 'perpustakaan-ui') &&
      activeSessionCount === 1
    ) {
      statusLabel = 'Tenang';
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
 * 8. Weekly Course Study Hours Breakdown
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
  const matched = FASILKOM_CAMPUS_SPOTS.find((spot) => matchesCampusSpot(spotLabel, spot.id));
  if (matched) {
    return { lat: matched.lat, lng: matched.lng };
  }
  return { lat: -6.370312, lng: 106.827062 };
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

/**
 * 12. Shared Study Materials & File Formatting Helpers
 */
export function formatFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function sanitizeMaterialUrl(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function detectMaterialLinkCategory(url: string): {
  category: SharedMaterialCategory;
  sourceLabel: string;
} {
  const lower = (url || '').toLowerCase();
  if (lower.includes('scele.cs.ui.ac.id') || lower.includes('emas.ui.ac.id')) {
    return { category: 'scele', sourceLabel: 'SCELE Fasilkom UI' };
  }
  if (lower.includes('github.com') || lower.includes('gitlab.com')) {
    return { category: 'github', sourceLabel: 'GitHub Repository' };
  }
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
    return { category: 'youtube', sourceLabel: 'YouTube Video' };
  }
  if (lower.includes('docs.google.com') || lower.includes('drive.google.com')) {
    return { category: 'gdocs', sourceLabel: 'Google Drive / Docs' };
  }
  return { category: 'other', sourceLabel: 'Tautan Referensi' };
}

export function detectFileCategory(fileName: string, mimeType = ''): SharedMaterialCategory {
  const lower = (fileName || '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('pdf') || lower.endsWith('.pdf')) return 'pdf';
  if (/\.(pptx?|odp)$/i.test(lower) || mime.includes('presentation')) return 'slide';
  if (/\.(xlsx?|csv|ods)$/i.test(lower) || mime.includes('spreadsheet')) return 'spreadsheet';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower)) return 'image';
  if (/\.(py|java|ts|tsx|js|jsx|c|cpp|sql|json|ipynb|go|rs)$/i.test(lower)) return 'code';
  if (/\.(zip|rar|7z|tar|gz)$/i.test(lower)) return 'archive';
  return 'docs';
}
