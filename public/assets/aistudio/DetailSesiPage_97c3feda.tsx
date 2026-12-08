import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  MapPin,
  Maximize2,
  MessageSquare,
  Music,
  PlusCircle,
  RotateCcw,
  Star,
  Trash2,
  User as UserIcon,
  Video,
  VolumeX,
} from 'lucide-react';
import { JURUSAN_MAP } from '../data/courses';
import {
  buildOfflineSessionMapsUrl,
  calculatePollPercentages,
  formatIndonesianDate,
  formatPomodoroTime,
  getCapacityStatus,
  sanitizeOnlineMeetingUrl,
  type StudySessionRecord,
} from '../utils/studyLogic';
import { GeminiStudyAssistant } from './GeminiStudyAssistant';
import { OfflineSessionMiniMap } from './OfflineLocationPicker';
import {
  getUserInitials,
  type FavoritePartnerItem,
  type GoalItem,
  type RoomRealtimeState,
  type RoutePath,
  type UserAccount,
} from './types';

interface DetailSesiPageProps {
  activeSession: StudySessionRecord | null;
  user: UserAccount;
  roomState: RoomRealtimeState | null;
  sessionGoals: GoalItem[];
  newGoalInput: string;
  onChangeNewGoalInput: (val: string) => void;
  onAddGoal: (e: React.FormEvent) => void;
  onToggleGoal: (goalId: string) => void;
  newFeynmanTopic: string;
  onChangeNewFeynmanTopic: (val: string) => void;
  onEnqueueFeynman: (e: React.FormEvent) => void;
  chatInput: string;
  onChangeChatInput: (val: string) => void;
  onSendChat: (e: React.FormEvent) => void;
  isFocusViewOpen: boolean;
  onSetFocusViewOpen: (open: boolean) => void;
  joinedSessionIds: string[];
  favoritePartners: FavoritePartnerItem[];
  onToggleFavoritePartner: (partner: {
    id: string;
    nama: string;
    initials: string;
    prodiLabel: string;
  }) => void;
  onLeaveSession: (sessionId: string) => void;
  onOpenCalendarModal: (session: StudySessionRecord) => void;
  onRoomStateSync: (nextState: RoomRealtimeState) => void;
  onSendWsAction: (payload: Record<string, unknown>) => void;
  onShowToast: (msg: string) => void;
  onNavigate: (route: RoutePath) => void;
}

export function DetailSesiPage({
  activeSession,
  user,
  roomState,
  sessionGoals,
  newGoalInput,
  onChangeNewGoalInput,
  onAddGoal,
  onToggleGoal,
  newFeynmanTopic,
  onChangeNewFeynmanTopic,
  onEnqueueFeynman,
  chatInput,
  onChangeChatInput,
  onSendChat,
  isFocusViewOpen,
  onSetFocusViewOpen,
  joinedSessionIds,
  favoritePartners,
  onToggleFavoritePartner,
  onLeaveSession,
  onOpenCalendarModal,
  onRoomStateSync,
  onSendWsAction,
  onShowToast,
  onNavigate,
}: DetailSesiPageProps) {
  const [isPollBuilderOpen, setIsPollBuilderOpen] = useState(false);
  const [pollQuestionInput, setPollQuestionInput] = useState('');
  const [pollSnippetInput, setPollSnippetInput] = useState('');
  const [pollOptA, setPollOptA] = useState('');
  const [pollOptB, setPollOptB] = useState('');
  const [pollOptC, setPollOptC] = useState('');
  const [pollCorrectIndex, setPollCorrectIndex] = useState(0);

  if (!activeSession) {
    return (
      <div className="max-w-3xl mx-auto py-8 flex flex-col gap-6 animate-entrance">
        <button
          type="button"
          onClick={() => onNavigate('/join-sesi')}
          className="inline-flex items-center gap-2 font-label text-label-lg text-navy hover:underline cursor-pointer self-start"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Kembali ke Cari Teman Belajar</span>
        </button>

        <section className="bg-light-surface-container-lowest border-2 border-dashed border-navy/25 rounded-xl p-8 text-center flex flex-col items-center gap-3 shadow-xs">
          <h1 className="font-headline text-headline-md text-navy">
            Sesi Belajar Tidak Ditemukan
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
            Sesi ini mungkin sudah dibatalkan oleh host atau tautan ruang belajar belum tersedia. Pilih sesi aktif lain atau buat sesi belajar baru.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('/join-sesi')}
              className="px-4 py-2.5 min-h-[44px] rounded-md bg-light-surface-container-low text-navy font-label text-label-lg hover:bg-pale-shell/40 cursor-pointer"
            >
              Cari Sesi Aktif
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/buat-sesi')}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-md bg-navy text-ivory font-label text-label-lg hover:opacity-95 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>Buat Sesi Baru</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  const syncState: RoomRealtimeState = roomState || {
    sessionId: activeSession.id,
    timerSeconds: 1500,
    timerRunning: false,
    pomodoroPhase: 'FOKUS (25M)',
    pairProgramming: {
      driver: `${user.nama} (Kamu)`,
      navigator: 'Menunggu Partner',
    },
    poll: null,
    feynmanQueue: [],
    chatMessages: [],
    sharedMaterials: [],
  };

  const pollStats = syncState.poll
    ? calculatePollPercentages(
        syncState.poll.votesByUser,
        syncState.poll.options.length
      )
    : { counts: [], percentages: [], totalVotes: 0 };

  const handleSubmitManualPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const q = pollQuestionInput.trim();
    const opts = [pollOptA.trim(), pollOptB.trim(), pollOptC.trim()].filter(Boolean);
    if (!q) {
      onShowToast('Tulis pertanyaan Concept Poll terlebih dahulu.');
      return;
    }
    if (opts.length < 2) {
      onShowToast('Isi minimal 2 pilihan jawaban Concept Poll.');
      return;
    }
    onSendWsAction({
      type: 'POLL_UPDATE',
      pollQuestion: q,
      pollCodeSnippet: pollSnippetInput.trim(),
      pollOptions: opts,
      correctIndex: Math.min(pollCorrectIndex, opts.length - 1),
    });
    setPollQuestionInput('');
    setPollSnippetInput('');
    setPollOptA('');
    setPollOptB('');
    setPollOptC('');
    setPollCorrectIndex(0);
    setIsPollBuilderOpen(false);
    onShowToast('Concept Poll berhasil dibuat untuk seluruh peserta ruangan!');
  };
  const doneGoalCount = sessionGoals.filter((g) => g.isDone).length;
  const cap = getCapacityStatus(
    activeSession.pesertaCount,
    activeSession.kapasitasMax
  );
  const remainingSlots = Math.max(
    0,
    activeSession.kapasitasMax - activeSession.pesertaCount
  );

  const vibeMeta = (() => {
    if (activeSession.vibes === 'mute') {
      return { label: 'Di-mute, fokus ngerjain', Icon: VolumeX };
    }
    if (activeSession.vibes === 'lagu') {
      return { label: 'Pakai lagu · Lo-Fi santai', Icon: Music };
    }
    return { label: 'Diskusi, boleh tanya & ngobrol', Icon: MessageSquare };
  })();

  const roomParticipants = (() => {
    const list: Array<{
      id: string;
      nama: string;
      initials: string;
      prodiLabel: string;
      isHost?: boolean;
      isSelf?: boolean;
    }> = [];

    const hostInitials = getUserInitials(activeSession.hostNama || 'MH');

    if (
      activeSession.hostId === user.uid ||
      activeSession.hostNama === user.nama
    ) {
      list.push({
        id: user.uid,
        nama: `${user.nama} (Kamu)`,
        initials: hostInitials,
        prodiLabel: `${JURUSAN_MAP[user.prodi]} '${String(user.angkatan).slice(-2)}`,
        isHost: true,
        isSelf: true,
      });
    } else {
      list.push({
        id: activeSession.hostId || 'host-sesi',
        nama: activeSession.hostNama,
        initials: hostInitials,
        prodiLabel: 'Pembuat Sesi · Fasilkom UI',
        isHost: true,
      });
      list.push({
        id: user.uid,
        nama: `${user.nama} (Kamu)`,
        initials: getUserInitials(user.nama),
        prodiLabel: `${JURUSAN_MAP[user.prodi]} '${String(user.angkatan).slice(-2)}`,
        isSelf: true,
      });
    }
    return list;
  })();

  const totalPhaseSeconds =
    syncState.pomodoroPhase === 'FOKUS (25M)' ? 1500 : 300;
  const progressRatio = Math.max(
    0,
    Math.min(1, syncState.timerSeconds / totalPhaseSeconds)
  );
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashoffset = ringCircumference * (1 - progressRatio);
  const isOffline = activeSession.mode === 'offline';

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6">
      {/* Contextual Back Link */}
      <div className="flex flex-wrap items-center justify-between gap-3 animate-entrance">
        <button
          type="button"
          onClick={() => onNavigate('/join-sesi')}
          className="inline-flex items-center gap-2 font-label text-label-lg text-navy hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Kembali ke Cari Teman Belajar</span>
        </button>

        <span className="font-mono text-mono-md text-light-on-surface-variant">
          {JURUSAN_MAP[activeSession.jurusan]} · {activeSession.courseKode}
        </span>
      </div>

      {/* Elevated Session Header Summary Card (Matched to Prototype) */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 sm:p-8 flex flex-col gap-6 shadow-xs animate-entrance">
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-light-outline-variant">
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-md font-label text-label-md font-semibold ${
                  isOffline
                    ? 'bg-soft-pink text-strawberry'
                    : 'bg-pale-shell text-navy'
                }`}
              >
                {isOffline ? 'Mode Offline' : 'Mode Online'}
              </span>
              <span className="px-3 py-1 rounded-md bg-light-tertiary-container text-on-dandelion font-label text-label-md font-semibold">
                {JURUSAN_MAP[activeSession.jurusan]}
              </span>
              <span className="px-3 py-1 rounded-md bg-light-surface-container text-navy font-mono text-mono-md font-semibold">
                {activeSession.courseKode}
              </span>
            </div>
            <h1 className="font-headline text-headline-lg text-navy tracking-tight">
              {activeSession.courseNama} ({activeSession.courseKode})
            </h1>
            <p className="font-title text-title-md text-light-on-surface-variant">
              Topik: {activeSession.tagAkademik}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-mono text-mono-md shrink-0 tabular-nums self-start font-semibold ${
              cap.badgeVariant === 'danger'
                ? 'bg-light-error-container text-light-on-error-container'
                : cap.badgeVariant === 'warning'
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-light-success-container text-light-on-success-container'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                cap.badgeVariant === 'danger'
                  ? 'bg-strawberry'
                  : cap.badgeVariant === 'warning'
                  ? 'bg-warning'
                  : 'bg-light-success'
              }`}
              aria-hidden="true"
            />
            <span>
              {activeSession.pesertaCount}/{activeSession.kapasitasMax} ·{' '}
              {remainingSlots > 0
                ? `Tersedia ${remainingSlots} tempat`
                : 'Kapasitas Penuh'}
            </span>
          </span>
        </header>

        {/* Key Attributes Grid */}
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-md bg-pale-shell/60 text-navy inline-flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <dt className="font-label text-label-md text-light-on-surface-variant">
                Jadwal &amp; Durasi
              </dt>
              <dd className="font-body text-body-lg text-light-on-surface tabular-nums">
                {formatIndonesianDate(activeSession.tanggal, true)} · {activeSession.jamMulai} WIB (
                {activeSession.durasiMenit} menit)
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-md bg-light-tertiary-container text-on-dandelion inline-flex items-center justify-center shrink-0">
              <vibeMeta.Icon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <dt className="font-label text-label-md text-light-on-surface-variant">
                Suasana Belajar
              </dt>
              <dd className="font-body text-body-lg text-light-on-surface">
                {vibeMeta.label}
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span
              className={`w-10 h-10 rounded-md inline-flex items-center justify-center shrink-0 ${
                isOffline ? 'bg-soft-pink text-strawberry' : 'bg-pale-shell text-navy'
              }`}
            >
              {isOffline ? (
                <MapPin className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Video className="w-5 h-5" aria-hidden="true" />
              )}
            </span>
            <div className="flex flex-col min-w-0">
              <dt className="font-label text-label-md text-light-on-surface-variant">
                Lokasi Pertemuan
              </dt>
              <dd className="flex flex-col gap-0.5 min-w-0">
                <span className="font-body text-body-lg text-light-on-surface break-words">
                  {activeSession.lokasi}
                </span>
                <a
                  href={
                    isOffline
                      ? buildOfflineSessionMapsUrl(activeSession)
                      : sanitizeOnlineMeetingUrl(activeSession.lokasi)
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-label text-label-md text-navy hover:underline"
                >
                  <span>
                    {isOffline ? 'Buka titik lokasi di Google Maps' : 'Buka ruang pertemuan online'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-md bg-light-surface-container text-navy inline-flex items-center justify-center shrink-0">
              <UserIcon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col">
              <dt className="font-label text-label-md text-light-on-surface-variant">
                Pembuat Sesi
              </dt>
              <dd className="font-body text-body-lg text-light-on-surface">
                {activeSession.hostNama} · Fasilkom UI
              </dd>
            </div>
          </div>
        </dl>

        {/* Deskripsi Sesi & Header Actions */}
        <div className="pt-4 border-t border-light-outline-variant flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5 max-w-2xl">
            <h2 className="font-headline text-headline-sm text-navy">Deskripsi Sesi</h2>
            <p className="font-body text-body-lg text-light-on-surface-variant text-pretty">
              {activeSession.deskripsi}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenCalendarModal(activeSession)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-md bg-ivory border-2 border-navy/25 text-navy font-label text-label-lg hover:bg-pale-shell/35 transition duration-state-change ease-state-change cursor-pointer whitespace-nowrap"
            >
              <Calendar className="w-4 h-4 text-navy shrink-0" aria-hidden="true" />
              <span>Simpan ke Google Calendar</span>
            </button>

            {joinedSessionIds.includes(activeSession.id) && (
              <button
                type="button"
                onClick={() => onLeaveSession(activeSession.id)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-md bg-light-error-container text-light-on-error-container font-label text-label-md hover:bg-strawberry hover:text-ivory transition duration-state-change ease-state-change cursor-pointer whitespace-nowrap"
              >
                <span>Keluar dari Sesi</span>
              </button>
            )}
          </div>
        </div>
      </article>

      {/* Two-Column Collaborative Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col gap-6 animate-entrance delay-1">
          {/* Pomodoro Timer Bersama + Pair Programming Role */}
          <section
            className={`rounded-xl p-6 flex flex-col gap-5 transition-colors duration-300 shadow-xs ${
              syncState.pomodoroPhase === 'FOKUS (25M)'
                ? 'bg-navy text-ivory'
                : 'bg-light-success text-light-on-success'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex flex-col gap-2">
                <span className="font-label text-label-md text-pale-shell opacity-95">
                  Pomodoro Timer Bersama
                </span>
                <div className="flex items-center gap-4">
                  {/* Circular SVG Ring */}
                  <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
                    <svg
                      className="w-24 h-24 -rotate-90"
                      viewBox="0 0 100 100"
                      aria-hidden="true"
                    >
                      <circle
                        cx="50"
                        cy="50"
                        r={ringRadius}
                        stroke="rgba(255,251,240,0.22)"
                        strokeWidth="6"
                        fill="none"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r={ringRadius}
                        stroke={syncState.pomodoroPhase === 'FOKUS (25M)' ? '#EDBD60' : '#FFFFFF'}
                        strokeWidth="6"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringDashoffset}
                      />
                    </svg>
                    <span className="absolute font-mono font-bold text-lg tabular-nums">
                      {formatPomodoroTime(syncState.timerSeconds)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span className="inline-flex self-start px-2.5 py-0.5 rounded-full bg-dandelion text-on-dandelion font-label text-label-md font-bold">
                      {syncState.pomodoroPhase}
                    </span>
                    <p className="font-body text-body-md opacity-95">
                      Siklus 25 menit fokus, 5 menit istirahat bareng tim.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSendWsAction({ type: 'POMODORO_TOGGLE' })}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-md bg-ivory text-navy font-label text-label-lg font-bold hover:bg-dandelion hover:text-on-dandelion active:scale-[0.98] transition duration-state-change ease-state-change cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {syncState.timerRunning ? 'Jeda' : 'Mulai Fokus'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendWsAction({ type: 'POMODORO_RESET' })}
                    aria-label="Reset timer"
                    className="inline-flex items-center justify-center w-11 h-11 rounded-md border border-ivory/35 text-ivory hover:bg-ivory/15 transition duration-state-change ease-state-change cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSetFocusViewOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-ivory/15 hover:bg-ivory/25 text-ivory font-label text-label-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Focus View Penuh</span>
                </button>
              </div>
            </div>

            {/* Pair Programming Role Switcher */}
            <div className="pt-4 border-t border-ivory/20 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 font-label text-label-md">
                <span className="px-2.5 py-1 rounded-md bg-ivory/15">
                  Driver: {syncState.pairProgramming.driver}
                </span>
                <span className="px-2.5 py-1 rounded-md bg-ivory/15">
                  Navigator: {syncState.pairProgramming.navigator}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSendWsAction({ type: 'PAIR_SWAP' })}
                className="px-3 py-1.5 rounded-md bg-dandelion text-on-dandelion font-label text-label-md font-bold hover:opacity-95 cursor-pointer whitespace-nowrap"
              >
                Tukar Peran (20m)
              </button>
            </div>
          </section>

          {/* Target Belajar Peserta (Goal Check-in) */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 flex flex-col gap-4 shadow-xs">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-headline text-headline-md text-navy">
                Target Belajar Sesi Ini
              </h2>
              <span className="px-2.5 py-0.5 rounded-md bg-pale-shell/60 font-mono text-label-md text-navy font-semibold tabular-nums">
                {doneGoalCount}/{sessionGoals.length} Selesai
              </span>
            </div>

            {sessionGoals.length === 0 ? (
              <div className="p-4 rounded-lg bg-light-surface-container-low border border-dashed border-light-outline-variant text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Belum ada target belajar yang ditulis. Tulis 1 target spesifikmu di bawah!
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {sessionGoals.map((goal) => (
                  <label
                    key={goal.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant/60 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={goal.isDone}
                        onChange={() => onToggleGoal(goal.id)}
                        className="w-4 h-4 rounded text-navy focus:ring-navy shrink-0"
                      />
                      <span
                        className={`font-body text-body-md ${
                          goal.isDone
                            ? 'line-through opacity-75 text-light-on-surface-variant'
                            : 'text-light-on-surface'
                        }`}
                      >
                        {goal.teksTarget}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-light-on-surface-variant shrink-0">
                      {goal.userName}
                    </span>
                  </label>
                ))}
              </div>
            )}

            <form onSubmit={onAddGoal} className="flex gap-2">
              <label htmlFor="detail-new-goal" className="sr-only">
                Tambah target belajarmu
              </label>
              <input
                id="detail-new-goal"
                type="text"
                value={newGoalInput}
                onChange={(e) => onChangeNewGoalInput(e.target.value)}
                placeholder="Tulis target belajarmu untuk sesi ini..."
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
              />
              <button
                type="submit"
                className="px-4 py-2 min-h-[44px] rounded-md bg-navy text-ivory font-label text-label-lg hover:opacity-95 transition duration-state-change ease-state-change cursor-pointer shrink-0"
              >
                Tambah
              </button>
            </form>
          </section>

          {/* Concept Poll & Feynman Teach-Back */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 flex flex-col gap-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-navy">
                Concept Poll &amp; Teach-Back
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-light-tertiary-container text-on-dandelion font-label text-label-md font-semibold tabular-nums">
                Active Recall · {pollStats.totalVotes} Suara
              </span>
            </div>

            {!syncState.poll ? (
              <div className="flex flex-col gap-3">
                {!isPollBuilderOpen ? (
                  <div className="p-4 rounded-lg bg-light-surface-container-low border border-dashed border-light-outline-variant text-center flex flex-col items-center gap-2.5">
                    <p className="font-title text-title-md text-navy">
                      Belum Ada Concept Poll Aktif
                    </p>
                    <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
                      Buat pertanyaan singkat untuk menguji pemahaman tim, atau ekstrak soal otomatis dari slide kuliah di panel asisten belajar.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsPollBuilderOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-md bg-navy text-ivory font-label text-label-md hover:opacity-95 cursor-pointer"
                    >
                      <PlusCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Buat Concept Poll</span>
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmitManualPoll}
                    className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-label-lg text-navy">
                        Buat Concept Poll Baru
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsPollBuilderOpen(false)}
                        className="font-label text-label-md text-light-on-surface-variant hover:text-navy cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                    <input
                      type="text"
                      value={pollQuestionInput}
                      onChange={(e) => setPollQuestionInput(e.target.value)}
                      placeholder="Tulis pertanyaan Concept Poll..."
                      className="w-full min-h-[42px] px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
                    />
                    <input
                      type="text"
                      value={pollSnippetInput}
                      onChange={(e) => setPollSnippetInput(e.target.value)}
                      placeholder="Potongan kode / rumus (opsional)..."
                      className="w-full min-h-[40px] px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-mono text-light-on-surface focus:outline-hidden focus:border-navy"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={pollOptA}
                        onChange={(e) => setPollOptA(e.target.value)}
                        placeholder="Opsi A"
                        className="min-h-[40px] px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
                      />
                      <input
                        type="text"
                        value={pollOptB}
                        onChange={(e) => setPollOptB(e.target.value)}
                        placeholder="Opsi B"
                        className="min-h-[40px] px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
                      />
                      <input
                        type="text"
                        value={pollOptC}
                        onChange={(e) => setPollOptC(e.target.value)}
                        placeholder="Opsi C (opsional)"
                        className="min-h-[40px] px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 font-label text-label-md text-light-on-surface">
                        <span>Kunci Jawaban:</span>
                        <select
                          value={pollCorrectIndex}
                          onChange={(e) => setPollCorrectIndex(Number(e.target.value))}
                          className="px-2.5 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-navy"
                        >
                          <option value={0}>Opsi A</option>
                          <option value={1}>Opsi B</option>
                          {pollOptC.trim() && <option value={2}>Opsi C</option>}
                        </select>
                      </label>
                      <button
                        type="submit"
                        className="px-4 py-2 min-h-[40px] rounded-md bg-navy text-ivory font-label text-label-md hover:opacity-95 cursor-pointer"
                      >
                        Terbitkan Poll
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <>
                <p className="font-body text-body-md text-light-on-surface">
                  <strong>ConcepTest:</strong> {syncState.poll.question}
                </p>
                {syncState.poll.codeSnippet && (
                  <code className="block font-mono text-xs bg-light-surface-container-low p-3 rounded-lg border border-light-outline-variant text-navy">
                    {syncState.poll.codeSnippet}
                  </code>
                )}

                <div className="grid grid-cols-1 gap-2.5">
                  {syncState.poll.options.map((opt, idx) => {
                    const pct = pollStats.percentages[idx] || 0;
                    const isSelected = syncState.poll?.votesByUser[user.uid] === idx;
                    const isCorrect =
                      Boolean(syncState.poll?.revealed) &&
                      idx === syncState.poll?.correctIndex;

                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          onSendWsAction({
                            type: 'POLL_VOTE',
                            userId: user.uid,
                            optionIndex: idx,
                          })
                        }
                        className={`w-full p-3 rounded-lg border text-left transition duration-state-change ease-state-change cursor-pointer ${
                          isCorrect
                            ? 'bg-light-success-container border-light-success'
                            : isSelected
                            ? 'bg-pale-shell/55 border-2 border-navy text-navy'
                            : 'bg-light-surface-container-low border-light-outline-variant hover:border-navy text-light-on-surface'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-label font-semibold mb-1.5">
                          <span>
                            {opt} {isCorrect ? '✓ (Benar)' : ''}
                          </span>
                          <span className="font-mono text-navy tabular-nums">
                            {pct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
                          <div
                            className="h-full bg-navy transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSendWsAction({ type: 'POLL_REVEAL' })}
                    className="flex-1 py-2.5 px-4 rounded-md bg-light-surface-container-low hover:bg-pale-shell/40 border border-light-outline-variant text-xs font-label font-semibold text-navy transition-colors cursor-pointer"
                  >
                    {syncState.poll.revealed
                      ? 'Sembunyikan Kunci Jawaban'
                      : 'Tampilkan Kunci Jawaban & Diskusikan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendWsAction({ type: 'POLL_CLEAR' })}
                    aria-label="Hapus Concept Poll"
                    className="inline-flex items-center gap-1.5 py-2.5 px-3 rounded-md bg-light-error-container text-light-on-error-container hover:bg-strawberry hover:text-ivory text-xs font-label font-semibold transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Hapus Poll</span>
                  </button>
                </div>
              </>
            )}

            {/* Feynman Teach-Back Queue */}
            <div className="pt-4 border-t border-light-outline-variant flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label text-label-md text-light-on-surface">
                  Antrean Feynman Teach-Back (5 mnt / giliran)
                </span>
                {syncState.feynmanQueue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onSendWsAction({ type: 'FEYNMAN_ADVANCE' })}
                    className="font-label text-label-md text-navy hover:underline cursor-pointer"
                  >
                    Lanjut Giliran Berikutnya
                  </button>
                )}
              </div>

              {syncState.feynmanQueue.length > 0 && (
                <div className="flex flex-col gap-2">
                  {syncState.feynmanQueue.map((fq, idx) => (
                    <div
                      key={fq.id}
                      className="p-2.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full font-mono text-xs flex items-center justify-center font-bold shrink-0 ${
                            fq.status === 'menjelaskan'
                              ? 'bg-navy text-ivory'
                              : 'bg-light-surface-container text-navy'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <span className="font-label text-xs font-semibold text-light-on-surface block truncate">
                            {fq.userName}
                          </span>
                          <span className="font-body text-xs text-light-on-surface-variant block truncate">
                            Topik: {fq.topik}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-navy shrink-0">
                        {fq.status === 'menjelaskan'
                          ? 'Menjelaskan'
                          : fq.status === 'selesai'
                          ? 'Selesai ✓'
                          : 'Menunggu'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={onEnqueueFeynman} className="flex flex-col sm:flex-row gap-2">
                <label htmlFor="feynman-topic-input" className="sr-only">
                  Topik penjelasan 5 menit
                </label>
                <input
                  id="feynman-topic-input"
                  type="text"
                  value={newFeynmanTopic}
                  onChange={(e) => onChangeNewFeynmanTopic(e.target.value)}
                  placeholder="Topik penjelasan 5 menit..."
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-xs font-body text-light-on-surface focus:outline-hidden focus:border-navy"
                />
                <button
                  type="submit"
                  className="px-4 py-2 min-h-[40px] rounded-md bg-strawberry text-ivory font-label text-label-md font-semibold hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Ambil Giliran Jelaskan
                </button>
              </form>
            </div>
          </section>

          {isOffline && (
            <OfflineSessionMiniMap
              lokasi={activeSession.lokasi}
              lokasiLat={activeSession.lokasiLat}
              lokasiLng={activeSession.lokasiLng}
              lokasiMapsUrl={activeSession.lokasiMapsUrl}
            />
          )}

          {/* Gemini AI Study Assistant, Chatbot & Shared Material Hub */}
          <GeminiStudyAssistant
            sessionId={activeSession.id}
            courseKode={activeSession.courseKode}
            courseNama={activeSession.courseNama}
            currentUserId={user.uid}
            currentUserName={user.nama}
            sessionHostId={activeSession.hostId}
            sharedMaterials={syncState.sharedMaterials || []}
            onRoomStateSync={onRoomStateSync}
            onShowToast={onShowToast}
            onApplyGeneratedPoll={(pollData) => {
              onSendWsAction({
                type: 'POLL_UPDATE',
                ...pollData,
              });
              onShowToast(
                'Soal Concept Poll baru diterapkan ke seluruh peserta ruangan!'
              );
            }}
          />
        </div>

        {/* Right Column: Participants & Live Coordination Chat (5 Cols) */}
        <div className="lg:col-span-5 flex flex-col gap-6 animate-entrance delay-2">
          {/* Participants List + Favorite Partner */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 flex flex-col gap-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-navy">
                Daftar Teman Belajar ({activeSession.pesertaCount}/{activeSession.kapasitasMax})
              </h2>
              <span className="font-label text-label-md text-light-success font-semibold tabular-nums">
                Tersedia {remainingSlots} slot
              </span>
            </div>

            <ul className="flex flex-col gap-2.5">
              {roomParticipants.map((p) => {
                const isFav = favoritePartners.some((fp) => fp.id === p.id);
                return (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant/80"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-full font-label text-label-md font-bold flex items-center justify-center shrink-0 ${
                          p.isHost
                            ? 'bg-navy text-ivory border-2 border-dandelion'
                            : 'bg-pale-shell text-navy'
                        }`}
                      >
                        {p.initials}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-label text-label-lg text-light-on-surface truncate">
                          {p.nama}
                        </span>
                        <span
                          className={`font-label text-label-md truncate ${
                            p.isHost ? 'text-strawberry' : 'text-light-on-surface-variant'
                          }`}
                        >
                          {p.prodiLabel}
                        </span>
                      </div>
                    </div>

                    {p.isHost ? (
                      <span className="px-2.5 py-0.5 rounded-full bg-navy text-ivory font-label text-label-md shrink-0">
                        Host
                      </span>
                    ) : (
                      !p.isSelf && (
                        <button
                          type="button"
                          onClick={() => onToggleFavoritePartner(p)}
                          aria-label={`Tandai ${p.nama} sebagai partner favorit`}
                          className={`p-2 rounded-md transition duration-state-change ease-state-change cursor-pointer shrink-0 ${
                            isFav
                              ? 'text-strawberry bg-soft-pink/70'
                              : 'text-light-outline hover:bg-pale-shell/40'
                          }`}
                        >
                          <Star
                            className="w-5 h-5"
                            fill={isFav ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          />
                        </button>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Chat & Koordinasi Sesi */}
          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 flex flex-col gap-4 lg:sticky lg:top-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-md text-navy">
                Chat Koordinasi
              </h2>
              <span className="font-label text-label-md text-navy tabular-nums">
                {activeSession.pesertaCount} Peserta
              </span>
            </div>

            <div className="flex flex-col gap-3 max-h-[380px] min-h-[220px] overflow-y-auto pr-1">
              {syncState.chatMessages.length === 0 ? (
                <div className="my-auto py-8 text-center">
                  <p className="font-title text-title-md text-navy mb-1">
                    Belum Ada Pesan Diskusi
                  </p>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Kirim pesan di bawah untuk koordinasi posisi meja atau link catatan.
                  </p>
                </div>
              ) : (
                syncState.chatMessages.map((msg) => {
                  const isMe = msg.userId === user.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-lg ${
                        isMe
                          ? 'bg-pale-shell/55 text-navy border border-navy/15'
                          : 'bg-light-surface-container-low text-light-on-surface'
                      }`}
                    >
                      <span
                        className={`font-label text-label-md block ${
                          isMe ? 'font-semibold text-navy' : 'text-strawberry font-semibold'
                        }`}
                      >
                        {isMe ? 'Kamu' : msg.userName} · {msg.waktu}
                      </span>
                      <p className="font-body text-body-md mt-0.5">{msg.pesan}</p>
                    </div>
                  );
                })
              )}
            </div>

            <form
              onSubmit={onSendChat}
              className="flex gap-2 pt-2 border-t border-light-outline-variant"
            >
              <label htmlFor="detail-chat-input" className="sr-only">
                Tulis pesan koordinasi
              </label>
              <input
                id="detail-chat-input"
                type="text"
                value={chatInput}
                onChange={(e) => onChangeChatInput(e.target.value)}
                placeholder="Kirim pesan ke peserta sesi..."
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
              />
              <button
                type="submit"
                className="px-4 py-2 min-h-[44px] rounded-md bg-strawberry text-ivory font-label text-label-lg hover:opacity-95 transition duration-state-change ease-state-change cursor-pointer shrink-0"
              >
                Kirim
              </button>
            </form>
          </section>
        </div>
      </div>

      {/* Immersive Pomodoro Focus View Modal */}
      {isFocusViewOpen && (
        <div
          className="fixed inset-0 z-50 bg-on-dandelion/95 backdrop-blur-md text-ivory flex flex-col items-center justify-center p-6 animate-page-transition"
          role="dialog"
          aria-modal="true"
          aria-label="Mode Fokus Penuh Pomodoro"
        >
          <div className="max-w-xl w-full text-center space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-ivory/10 border border-ivory/20 font-mono text-xs text-dandelion">
              <span>
                {activeSession.pesertaCount} Peserta di Ruang · {activeSession.courseNama}
              </span>
            </div>

            {(() => {
              const focusR = 96;
              const focusCirc = 2 * Math.PI * focusR;
              const focusOffset = focusCirc * (1 - progressRatio);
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
                      r={focusR}
                      stroke="rgba(255,251,240,0.14)"
                      strokeWidth="10"
                      fill="none"
                    />
                    <circle
                      cx="110"
                      cy="110"
                      r={focusR}
                      stroke={
                        syncState.pomodoroPhase === 'FOKUS (25M)'
                          ? '#EDBD60'
                          : '#34D399'
                      }
                      strokeWidth="10"
                      strokeLinecap="round"
                      fill="none"
                      strokeDasharray={focusCirc}
                      strokeDashoffset={focusOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-xs uppercase tracking-widest text-pale-shell mb-1">
                      {syncState.pomodoroPhase}
                    </span>
                    <span className="font-mono font-bold text-5xl tracking-tight tabular-nums">
                      {formatPomodoroTime(syncState.timerSeconds)}
                    </span>
                  </div>
                </div>
              );
            })()}

            <div className="p-4 rounded-xl bg-ivory/10 border border-ivory/15 max-w-md mx-auto">
              <div className="font-label text-xs font-semibold text-pale-shell mb-1">
                Target Belajar Sesi Ini ({doneGoalCount}/{sessionGoals.length} selesai)
              </div>
              <p className="font-body text-sm text-ivory">
                {sessionGoals.find((g) => !g.isDone)?.teksTarget ||
                  `Fokus menyelesaikan materi ${activeSession.courseNama}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onSendWsAction({ type: 'POMODORO_TOGGLE' })}
                className="px-6 py-3 rounded-md bg-dandelion text-on-dandelion font-label font-bold text-sm hover:opacity-95 cursor-pointer"
              >
                {syncState.timerRunning ? 'Jeda Timer' : 'Mulai Fokus'}
              </button>
              <button
                type="button"
                onClick={() => onSetFocusViewOpen(false)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-md bg-ivory/15 hover:bg-ivory/25 text-ivory font-label font-semibold text-sm cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Keluar dari Focus View</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
