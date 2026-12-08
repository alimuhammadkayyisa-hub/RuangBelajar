import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  Music,
  PlusCircle,
  Search,
  Video,
  VolumeX,
} from 'lucide-react';
import type { JurusanCode } from '../data/courses';
import {
  ALL_CURRICULUM_2024_COURSES,
  IK_LABORATORIES,
  PROGRAM_CURRICULUM_SUMMARIES,
  SI_LABORATORIES,
} from '../data/curriculum2024';
import {
  INDONESIAN_MONTHS,
  buildCalendarDaysGrid,
  buildOfflineSessionMapsUrl,
  formatIndonesianDate,
  getCapacityStatus,
  getCurrentWibYearMonth,
  matchesCampusSpot,
  type AcademicTag,
  type SessionVibe,
  type SpotDensityInfo,
  type StudySessionRecord,
} from '../utils/studyLogic';
import { FasilkomCampusMap } from './FasilkomCampusMap';
import type { RoutePath } from './types';

type SessionSortOrder = 'NEAREST' | 'MOST_SLOTS' | 'COURSE_AZ';

const ACADEMIC_TAG_OPTIONS: Array<{ id: 'ALL' | AcademicTag; label: string }> = [
  { id: 'ALL', label: 'Semua Topik' },
  { id: 'Persiapan Quiz', label: 'Persiapan Quiz' },
  { id: 'Review Materi', label: 'Review Materi' },
  { id: 'Praktikum', label: 'Praktikum' },
  { id: 'TP', label: 'Tugas Pemrograman (TP)' },
  { id: 'UTS/UAS', label: 'Persiapan UTS/UAS' },
];

const VIBE_FILTER_OPTIONS: Array<{ id: 'ALL' | SessionVibe; label: string }> = [
  { id: 'ALL', label: 'Semua Suasana' },
  { id: 'diskusi', label: 'Diskusi Aktif' },
  { id: 'lagu', label: 'Pakai Lagu' },
  { id: 'mute', label: 'Tenang / Mute' },
];

interface JoinSesiPageProps {
  sessions: StudySessionRecord[];
  spotStatuses: SpotDensityInfo[];
  joinedSessionIds: string[];
  currentUserId: string;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  modeFilter: 'ALL' | 'offline' | 'online';
  onChangeModeFilter: (m: 'ALL' | 'offline' | 'online') => void;
  jurusanFilter: 'ALL' | JurusanCode;
  onChangeJurusanFilter: (j: 'ALL' | JurusanCode) => void;
  labOrClusterFilter: string;
  onChangeLabOrClusterFilter: (val: string) => void;
  onlyAvailable: boolean;
  onToggleOnlyAvailable: () => void;
  selectedCampusSpotId: string | null;
  onSelectCampusSpotId: (spotId: string | null) => void;
  onJoinSession: (session: StudySessionRecord) => void;
  onNavigate: (route: RoutePath) => void;
}

const SPOT_DESCRIPTIONS: Record<string, string> = {
  'gedung-baru-fasilkom': 'Meja kolaborasi & AC',
  'gedung-lama-fasilkom': 'Area belajar tenang',
  'perpustakaan-ui': 'Silent zone & bilik fokus',
  'kylau-common-space': 'Co-working & diskusi',
  'pndar-all-day': 'Kafe & ruang fokus',
};

const QUICK_SEARCH_CHIPS = [
  { label: 'Semua', value: '' },
  { label: 'Basis Data', value: 'Basis Data' },
  { label: 'Struktur Data', value: 'Struktur Data' },
  { label: 'Sistem Operasi', value: 'Sistem Operasi' },
];

export function JoinSesiPage({
  sessions,
  spotStatuses,
  joinedSessionIds,
  currentUserId,
  searchQuery,
  onChangeSearchQuery,
  modeFilter,
  onChangeModeFilter,
  jurusanFilter,
  onChangeJurusanFilter,
  labOrClusterFilter,
  onChangeLabOrClusterFilter,
  onlyAvailable,
  onToggleOnlyAvailable,
  selectedCampusSpotId,
  onSelectCampusSpotId,
  onJoinSession,
  onNavigate,
}: JoinSesiPageProps) {
  const initialWibMonth = getCurrentWibYearMonth();
  const [calendarYear, setCalendarYear] = useState<number>(initialWibMonth.year);
  const [calendarMonth, setCalendarMonth] = useState<number>(initialWibMonth.monthZeroIndexed);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [showCampusMap, setShowCampusMap] = useState<boolean>(false);
  const [tagFilter, setTagFilter] = useState<'ALL' | AcademicTag>('ALL');
  const [vibeFilter, setVibeFilter] = useState<'ALL' | SessionVibe>('ALL');
  const [sortBy, setSortBy] = useState<SessionSortOrder>('NEAREST');

  const calendarCells = useMemo(
    () => buildCalendarDaysGrid(calendarYear, calendarMonth, sessions),
    [calendarYear, calendarMonth, sessions]
  );

  const changeMonth = (delta: number) => {
    let nextMonth = calendarMonth + delta;
    let nextYear = calendarYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setCalendarMonth(nextMonth);
    setCalendarYear(nextYear);
  };

  const labAndClusterOptions: Array<{ code: string; label: string }> = useMemo(
    () => [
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
    ],
    []
  );

  const filteredSessions = useMemo(() => {
    const matched = sessions.filter((s) => {
      if (s.isDropIn || s.status === 'dibatalkan') return false;
      if (selectedDate && s.tanggal !== selectedDate) return false;
      if (modeFilter !== 'ALL' && s.mode !== modeFilter) return false;
      if (jurusanFilter !== 'ALL' && s.jurusan !== jurusanFilter) return false;
      if (tagFilter !== 'ALL' && s.tagAkademik !== tagFilter) return false;
      if (vibeFilter !== 'ALL' && s.vibes !== vibeFilter) return false;
      if (labOrClusterFilter !== 'ALL') {
        const matchedCourse = ALL_CURRICULUM_2024_COURSES.find(
          (c) =>
            c.course_name.toLowerCase() === s.courseNama.toLowerCase() &&
            (jurusanFilter === 'ALL' ||
              c.program_id === (jurusanFilter === 'AI' ? 'KA' : jurusanFilter))
        );
        if (!matchedCourse) return false;
        const matchesLab = matchedCourse.laboratories.includes(labOrClusterFilter);
        const matchesCluster = matchedCourse.course_group === labOrClusterFilter;
        if (!matchesLab && !matchesCluster) return false;
      }
      if (onlyAvailable && s.pesertaCount >= s.kapasitasMax) return false;
      if (selectedCampusSpotId) {
        if (!matchesCampusSpot(s.lokasi, selectedCampusSpotId)) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${s.courseKode} ${s.courseNama} ${s.lokasi} ${s.tagAkademik} ${s.hostNama} ${s.deskripsi}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'MOST_SLOTS') {
        const slotsA = Math.max(0, a.kapasitasMax - a.pesertaCount);
        const slotsB = Math.max(0, b.kapasitasMax - b.pesertaCount);
        if (slotsB !== slotsA) return slotsB - slotsA;
      } else if (sortBy === 'COURSE_AZ') {
        const cmp = a.courseNama.localeCompare(b.courseNama, 'id-ID');
        if (cmp !== 0) return cmp;
      }
      const dtA = `${a.tanggal}T${a.jamMulai}`;
      const dtB = `${b.tanggal}T${b.jamMulai}`;
      return dtA.localeCompare(dtB);
    });
  }, [
    sessions,
    selectedDate,
    modeFilter,
    jurusanFilter,
    tagFilter,
    vibeFilter,
    sortBy,
    labOrClusterFilter,
    onlyAvailable,
    selectedCampusSpotId,
    searchQuery,
  ]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedDate) count += 1;
    if (modeFilter !== 'ALL') count += 1;
    if (jurusanFilter !== 'ALL') count += 1;
    if (labOrClusterFilter !== 'ALL') count += 1;
    if (tagFilter !== 'ALL') count += 1;
    if (vibeFilter !== 'ALL') count += 1;
    if (onlyAvailable) count += 1;
    if (selectedCampusSpotId) count += 1;
    if (searchQuery.trim()) count += 1;
    return count;
  }, [
    selectedDate,
    modeFilter,
    jurusanFilter,
    labOrClusterFilter,
    tagFilter,
    vibeFilter,
    onlyAvailable,
    selectedCampusSpotId,
    searchQuery,
  ]);

  const resetAllFilters = () => {
    setSelectedDate(null);
    setTagFilter('ALL');
    setVibeFilter('ALL');
    setSortBy('NEAREST');
    onChangeModeFilter('ALL');
    onChangeJurusanFilter('ALL');
    onChangeLabOrClusterFilter('ALL');
    if (onlyAvailable) {
      onToggleOnlyAvailable();
    }
    onChangeSearchQuery('');
    onSelectCampusSpotId(null);
  };

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6">
      {/* Page Header & Search Bar inside Pale Shell Banner */}
      <header className="relative overflow-hidden bg-pale-shell/60 border-2 border-navy/20 rounded-xl p-5 sm:p-6 flex flex-col gap-4 animate-entrance">
        <div className="flex flex-col gap-1 relative z-10">
          <h1 className="font-headline text-headline-lg text-navy">
            Cari &amp; Join Sesi Belajar
          </h1>
          <p className="font-body text-body-lg text-light-on-primary-container">
            Cari mata kuliah dan pilih tanggal pada kalender untuk melihat sesi yang tersedia di Fasilkom UI.
          </p>
        </div>

        {/* 1. Pencarian Mata Kuliah + Quick Filter */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center relative z-10">
          <label htmlFor="join-course-search" className="flex-1 relative flex items-center">
            <span className="sr-only">Cari mata kuliah</span>
            <Search
              className="w-5 h-5 absolute left-3.5 text-navy pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="join-course-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearchQuery(e.target.value)}
              placeholder="Cari mata kuliah, misalnya Basis Data, SDA, atau PBP..."
              className="w-full min-h-[44px] rounded-md bg-light-surface-container-lowest border border-light-outline-variant pl-10 pr-4 py-2.5 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {QUICK_SEARCH_CHIPS.map((chip) => {
              const isActive =
                chip.value === ''
                  ? searchQuery.trim() === ''
                  : searchQuery.trim().toLowerCase() === chip.value.toLowerCase();
              return (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => onChangeSearchQuery(chip.value)}
                  className={`px-3.5 py-2 rounded-full font-label text-label-md transition-colors duration-state-change cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-navy text-ivory'
                      : 'bg-light-surface-container-lowest border border-light-outline-variant text-navy hover:border-navy'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Status Keramaian Spot Kampus Fasilkom */}
      <section
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-5 flex flex-col gap-3 animate-entrance"
        aria-label="Status spot belajar Fasilkom UI"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-strawberry shrink-0" aria-hidden="true" />
            <span className="font-label text-label-lg text-navy">
              Spot Belajar Kampus Fasilkom UI
            </span>
          </div>
          <div className="flex items-center gap-3">
            {selectedCampusSpotId && (
              <button
                type="button"
                onClick={() => onSelectCampusSpotId(null)}
                className="font-label text-label-md text-strawberry hover:underline cursor-pointer"
              >
                Reset Spot
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCampusMap((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-pale-shell/60 text-navy font-label text-label-md hover:bg-pale-shell transition-colors cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{showCampusMap ? 'Tutup Peta Kampus' : 'Lihat Peta Kampus'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {spotStatuses.map((spot) => {
            const isSelected = selectedCampusSpotId === spot.spotId;
            return (
              <button
                key={spot.spotId}
                type="button"
                onClick={() => onSelectCampusSpotId(isSelected ? null : spot.spotId)}
                className={`p-3 rounded-lg text-left flex flex-col gap-1 transition duration-state-change cursor-pointer border ${
                  isSelected
                    ? 'bg-navy text-ivory border-navy'
                    : 'bg-light-surface-container-low border-transparent hover:border-navy/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-label text-label-md ${
                      isSelected ? 'text-ivory' : 'text-navy'
                    }`}
                  >
                    {spot.nama}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-label text-[11px] font-semibold shrink-0 ${
                      isSelected
                        ? 'bg-dandelion text-on-dandelion'
                        : spot.statusLabel === 'Ramai'
                        ? 'bg-light-warning-container text-light-on-warning-container'
                        : 'bg-light-success-container text-light-on-success-container'
                    }`}
                  >
                    {spot.statusLabel}
                  </span>
                </div>
                <span
                  className={`font-body text-xs ${
                    isSelected ? 'text-pale-shell' : 'text-light-on-surface-variant'
                  }`}
                >
                  {SPOT_DESCRIPTIONS[spot.spotId] || 'Area belajar'} · {spot.activeSessionCount} sesi
                </span>
              </button>
            );
          })}
        </div>

        {showCampusMap && (
          <div className="pt-2">
            <FasilkomCampusMap
              spotStatuses={spotStatuses}
              selectedSpotId={selectedCampusSpotId}
              onSelectSpot={(_spotName, spotId) => {
                onSelectCampusSpotId(selectedCampusSpotId === spotId ? null : spotId);
              }}
            />
          </div>
        )}
      </section>

      {/* Curriculum Prodi, Lab, Topik Akademik, Suasana & Urutan Filter Strip */}
      <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 flex flex-col gap-3 animate-entrance delay-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-label text-label-md font-semibold text-light-on-surface-variant mr-1">
              Program Studi:
            </span>
            {(
              [
                { id: 'ALL' as const, label: 'Semua Prodi' },
                { id: 'SI' as const, label: 'SI' },
                { id: 'IK' as const, label: 'IK' },
                { id: 'AI' as const, label: 'KA' },
              ]
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => onChangeJurusanFilter(chip.id)}
                className={`px-3 py-1 rounded-full font-label text-label-md cursor-pointer transition-colors whitespace-nowrap ${
                  jurusanFilter === chip.id
                    ? 'bg-navy text-ivory'
                    : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-navy'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="join-lab-select"
              className="font-label text-label-md font-semibold text-light-on-surface-variant whitespace-nowrap"
            >
              Lab &amp; Rumpun:
            </label>
            <select
              id="join-lab-select"
              value={labOrClusterFilter}
              onChange={(e) => onChangeLabOrClusterFilter(e.target.value)}
              className="px-3 py-1.5 min-h-[38px] rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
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

        {/* Essential Discovery Filters: Topik Akademik, Suasana Belajar, Urutkan Sesi & Reset */}
        <div className="pt-3 border-t border-light-outline-variant flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-label text-label-md font-semibold text-light-on-surface-variant mr-1">
              Topik:
            </span>
            {ACADEMIC_TAG_OPTIONS.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => setTagFilter(tag.id)}
                className={`px-2.5 py-1 rounded-full font-label text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  tagFilter === tag.id
                    ? 'bg-dandelion text-on-dandelion'
                    : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-navy'
                }`}
              >
                {tag.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="join-vibe-select"
              className="font-label text-xs font-semibold text-light-on-surface-variant whitespace-nowrap"
            >
              Suasana:
            </label>
            <select
              id="join-vibe-select"
              value={vibeFilter}
              onChange={(e) => setVibeFilter(e.target.value as 'ALL' | SessionVibe)}
              className="px-2.5 py-1.5 min-h-[36px] rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
            >
              {VIBE_FILTER_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>

            <label
              htmlFor="join-sort-select"
              className="font-label text-xs font-semibold text-light-on-surface-variant whitespace-nowrap ml-1"
            >
              Urutkan:
            </label>
            <select
              id="join-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SessionSortOrder)}
              className="px-2.5 py-1.5 min-h-[36px] rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
            >
              <option value="NEAREST">Jadwal Terdekat</option>
              <option value="MOST_SLOTS">Slot Tersedia Terbanyak</option>
              <option value="COURSE_AZ">Nama Mata Kuliah (A-Z)</option>
            </select>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                data-testid="reset-all-search-filters"
                className="px-3 py-1.5 min-h-[36px] rounded-md bg-soft-pink/70 border border-strawberry/40 text-strawberry font-label text-xs font-semibold hover:bg-soft-pink cursor-pointer whitespace-nowrap"
              >
                Reset Filter ({activeFilterCount})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Two-Column Layout: Monthly Calendar (5 Cols) + Session List (7 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Calendar */}
        <section
          className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 flex flex-col gap-4 animate-entrance delay-1"
          aria-label="Kalender bulanan sesi belajar"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm text-navy">
              {INDONESIAN_MONTHS[calendarMonth]} {calendarYear}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => changeMonth(-1)}
                aria-label="Bulan sebelumnya"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant text-navy hover:bg-pale-shell/60 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => changeMonth(1)}
                aria-label="Bulan berikutnya"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-surface-container-low border border-light-outline-variant text-navy hover:bg-pale-shell/60 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center">
            <span className="font-label text-label-md text-strawberry py-1">Min</span>
            <span className="font-label text-label-md text-light-on-surface-variant py-1">Sen</span>
            <span className="font-label text-label-md text-light-on-surface-variant py-1">Sel</span>
            <span className="font-label text-label-md text-light-on-surface-variant py-1">Rab</span>
            <span className="font-label text-label-md text-light-on-surface-variant py-1">Kam</span>
            <span className="font-label text-label-md text-light-on-surface-variant py-1">Jum</span>
            <span className="font-label text-label-md text-navy py-1">Sab</span>
          </div>

          {/* Calendar Dates Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell) => {
              if (!cell.dayNumber || !cell.dateStr) {
                return <div key={cell.key} className="h-10" />;
              }
              const isSelected = selectedDate === cell.dateStr;
              const hasSessions = cell.sessionCount > 0;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() =>
                    setSelectedDate((prev) => (prev === cell.dateStr ? null : cell.dateStr))
                  }
                  aria-label={`${cell.dayNumber} ${INDONESIAN_MONTHS[calendarMonth]} ${calendarYear}${
                    hasSessions ? ` (${cell.sessionCount} sesi)` : ''
                  }`}
                  className={`h-10 w-full rounded-md font-mono text-mono-md tabular-nums flex items-center justify-center transition duration-state-change cursor-pointer ${
                    isSelected
                      ? 'bg-navy text-ivory ring-2 ring-offset-2 ring-navy font-semibold'
                      : hasSessions
                      ? 'bg-calendar-available text-on-calendar-available hover:opacity-90'
                      : 'bg-calendar-empty text-on-calendar-empty hover:bg-light-surface-container-highest'
                  }`}
                >
                  {cell.dayNumber}
                </button>
              );
            })}
          </div>

          {/* Legend & Reset */}
          <div className="pt-3 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5 font-label text-label-md text-light-on-surface-variant">
                <span className="w-3.5 h-3.5 rounded-sm bg-navy inline-block" />
                <span>Dipilih</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-label-md text-light-on-surface-variant">
                <span className="w-3.5 h-3.5 rounded-sm bg-calendar-available inline-block" />
                <span>Ada sesi</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-label text-label-md text-light-on-surface-variant">
                <span className="w-3.5 h-3.5 rounded-sm bg-calendar-empty inline-block" />
                <span>Kosong</span>
              </span>
            </div>

            <button
              type="button"
              onClick={resetAllFilters}
              className="font-label text-label-md text-navy hover:underline cursor-pointer whitespace-nowrap"
            >
              Semua Tanggal
            </button>
          </div>
        </section>

        {/* Session List Column */}
        <section
          className="lg:col-span-7 flex flex-col gap-4 animate-entrance delay-2"
          aria-label="Daftar sesi tersedia"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              {selectedDate
                ? `Sesi pada ${formatIndonesianDate(selectedDate)}`
                : 'Semua Jadwal Sesi Belajar'}
            </h2>
            <span className="px-3 py-1 rounded-full bg-pale-shell/70 text-navy font-mono text-mono-md tabular-nums w-fit">
              {filteredSessions.length} sesi ditemukan
            </span>
          </div>

          {/* Mode & Availability Filter Pills */}
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Filter sesi belajar"
          >
            {(
              [
                { id: 'ALL', label: 'Semua Mode' },
                { id: 'offline', label: 'Offline' },
                { id: 'online', label: 'Online' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeModeFilter(m.id)}
                className={`px-3.5 py-2 min-h-[40px] rounded-full font-label text-label-md transition duration-state-change cursor-pointer whitespace-nowrap ${
                  modeFilter === m.id
                    ? 'bg-navy text-ivory'
                    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-navy'
                }`}
              >
                {m.label}
              </button>
            ))}

            <button
              type="button"
              aria-pressed={onlyAvailable}
              onClick={onToggleOnlyAvailable}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-full font-label text-label-md transition duration-state-change cursor-pointer whitespace-nowrap ${
                onlyAvailable
                  ? 'bg-soft-pink/75 border border-strawberry text-navy'
                  : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:border-strawberry'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-strawberry shrink-0" aria-hidden="true" />
              <span>Hanya yang Tersedia</span>
            </button>
          </div>

          {/* Session Cards */}
          {filteredSessions.length === 0 ? (
            <div className="bg-light-surface-container-lowest border-2 border-dashed border-navy/25 rounded-xl p-8 text-center flex flex-col items-center gap-3">
              <p className="font-title text-title-md text-navy">
                Belum ada sesi yang cocok
              </p>
              <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
                {sessions.filter((s) => !s.isDropIn && s.status !== 'dibatalkan').length === 0
                  ? 'Belum ada mahasiswa yang menerbitkan jadwal sesi belajar. Yuk buat sesi belajar pertamamu!'
                  : 'Coba pilih tanggal lain, tampilkan semua tanggal, ubah filter mode, atau buat sesi baru.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    className="px-4 py-2 min-h-[40px] rounded-md bg-light-surface-container-low text-navy font-label text-label-md hover:bg-light-surface-container cursor-pointer"
                  >
                    Tampilkan Semua Tanggal
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate('/buat-sesi')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-md bg-navy text-ivory font-label text-label-md hover:opacity-90 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Buat Sesi Baru</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {filteredSessions.map((ses) => {
                const cap = getCapacityStatus(ses.pesertaCount, ses.kapasitasMax);
                const isJoined =
                  joinedSessionIds.includes(ses.id) || ses.hostId === currentUserId;
                const isOffline = ses.mode === 'offline';

                return (
                  <article
                    key={ses.id}
                    className={`rounded-xl overflow-hidden flex flex-col card-interactive border-2 ${
                      isOffline
                        ? 'bg-soft-pink/55 border-strawberry/30'
                        : 'bg-pale-shell/40 border-navy/25'
                    }`}
                  >
                    {/* Header Ribbon */}
                    <div
                      className={`px-5 py-3 flex items-center justify-between gap-2 ${
                        isOffline ? 'bg-soft-pink-deep/85' : 'bg-pale-shell/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-ivory font-label text-label-md ${
                            isOffline ? 'text-strawberry' : 'text-navy'
                          }`}
                        >
                          {isOffline ? (
                            <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Video className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{isOffline ? 'Offline' : 'Online'}</span>
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-dandelion text-on-dandelion font-label text-label-md">
                          {ses.tagAkademik}
                        </span>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-mono-md shrink-0 tabular-nums ${
                          cap.badgeVariant === 'danger'
                            ? 'bg-light-error-container text-light-on-error-container'
                            : cap.badgeVariant === 'warning'
                            ? 'bg-light-warning-container text-light-on-warning-container'
                            : 'bg-light-success-container text-light-on-success-container'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            cap.badgeVariant === 'danger'
                              ? 'bg-light-error'
                              : cap.badgeVariant === 'warning'
                              ? 'bg-light-warning'
                              : 'bg-light-success'
                          }`}
                          aria-hidden="true"
                        />
                        <span>
                          {ses.pesertaCount}/{ses.kapasitasMax}
                        </span>
                      </span>
                    </div>

                    {/* Body */}
                    <div className="p-5 flex flex-col gap-3">
                      <h3 className="font-headline text-headline-sm text-navy">
                        {ses.courseNama} ({ses.courseKode})
                      </h3>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <p
                          className={`inline-flex items-center gap-1.5 font-mono text-mono-md tabular-nums ${
                            isOffline ? 'text-on-soft-pink' : 'text-light-on-primary-container'
                          }`}
                        >
                          <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>
                            {formatIndonesianDate(ses.tanggal, true)} · {ses.jamMulai} WIB · Durasi{' '}
                            {ses.durasiMenit} menit
                          </span>
                        </p>
                        <p className="inline-flex items-center gap-1.5 font-label text-label-md text-navy">
                          {isOffline ? (
                            <MapPin className="w-4 h-4 text-strawberry shrink-0" aria-hidden="true" />
                          ) : (
                            <Video className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />
                          )}
                          <span>{ses.lokasi}</span>
                        </p>
                        {isOffline && (
                          <a
                            href={buildOfflineSessionMapsUrl(ses)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-label text-label-md text-navy hover:underline"
                          >
                            <span>Google Maps</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </div>

                      <p
                        className={`font-body text-body-md ${
                          isOffline ? 'text-on-soft-pink' : 'text-light-on-primary-container'
                        }`}
                      >
                        {ses.deskripsi}
                      </p>

                      <footer
                        className={`pt-3.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isOffline ? 'border-strawberry/20' : 'border-navy/20'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-ivory text-navy font-label text-label-md">
                            {ses.vibes === 'lagu' ? (
                              <Music className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : ses.vibes === 'mute' ? (
                              <VolumeX className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>
                              {ses.vibes === 'lagu'
                                ? 'Pakai lagu'
                                : ses.vibes === 'mute'
                                ? 'Tenang, semua di-mute'
                                : 'Diskusi, boleh tanya dan ngobrol'}
                            </span>
                          </span>
                          <span
                            className={`font-body text-body-md ${
                              isOffline ? 'text-on-soft-pink' : 'text-light-on-primary-container'
                            }`}
                          >
                            Oleh {ses.hostNama}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/sesi/${ses.id}`)}
                            className={`px-3.5 py-2 min-h-[42px] rounded-lg border bg-ivory text-navy font-label text-label-lg transition-colors duration-state-change cursor-pointer ${
                              isOffline
                                ? 'border-strawberry/35 hover:bg-soft-pink/40'
                                : 'border-navy/30 hover:bg-pale-shell/30'
                            }`}
                          >
                            Lihat Detail
                          </button>
                          <button
                            type="button"
                            disabled={cap.isFull && !isJoined}
                            onClick={() => onJoinSession(ses)}
                            className={`px-4 py-2 min-h-[42px] rounded-lg font-label text-label-lg transition duration-state-change cursor-pointer whitespace-nowrap ${
                              isJoined
                                ? 'bg-light-success-container text-light-on-success-container hover:opacity-90'
                                : cap.isFull
                                ? 'bg-calendar-empty text-on-calendar-empty cursor-not-allowed'
                                : isOffline
                                ? 'bg-strawberry text-light-on-secondary hover:opacity-90'
                                : 'bg-navy text-ivory hover:opacity-90'
                            }`}
                          >
                            {isJoined ? 'Masuk Ruang' : cap.isFull ? 'Penuh' : 'Join'}
                          </button>
                        </div>
                      </footer>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
