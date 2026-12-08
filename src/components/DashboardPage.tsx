import React from 'react';
import {
  ArrowRight,
  Bell,
  Building2,
  Clock,
  Flame,
  Laptop,
  MapPin,
  MessageSquare,
  Music,
  PenLine,
  PlusCircle,
  Search,
  Users,
  Video,
  VolumeX,
} from 'lucide-react';
import {
  formatIndonesianDate,
  getCapacityStatus,
  type StudySessionRecord,
} from '../utils/studyLogic';
import { StationeryHeroSvg } from './BrandMark';
import type { AppNotification, RoutePath, UserAccount } from './types';

interface CourseHourItem {
  courseKode: string;
  courseNama: string;
  totalMinutes: number;
  totalHours: number;
  percentageOfMax: number;
}

interface DashboardPageProps {
  user: UserAccount;
  sessions: StudySessionRecord[];
  createdCount: number;
  joinedCount: number;
  joinedSessionIds: string[];
  courseBreakdown: CourseHourItem[];
  notifications: AppNotification[];
  onNavigate: (route: RoutePath) => void;
  onDropInFocusNow: () => void;
  onJoinSession: (session: StudySessionRecord) => void;
}

export function DashboardPage({
  user,
  sessions,
  createdCount,
  joinedCount,
  joinedSessionIds,
  courseBreakdown,
  notifications,
  onNavigate,
  onDropInFocusNow,
  onJoinSession,
}: DashboardPageProps) {
  const firstName = (user.nama || 'Mahasiswa').trim().split(/\s+/)[0];
  const upcomingSessions = sessions.filter((s) => !s.isDropIn && s.status !== 'dibatalkan');
  const nextSession = upcomingSessions[0] || null;
  const unreadNotif = notifications.find((n) => !n.isRead) || null;

  const activeFocusCount = sessions
    .filter((s) => s.status !== 'dibatalkan')
    .reduce((sum, s) => sum + (s.pesertaCount || 0), 0);

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-8">
      {/* A. Greeting Hero Banner (Pale Shell + Flat Stationery Illustration) */}
      <section className="relative overflow-hidden bg-pale-shell/65 border-2 border-navy/20 rounded-xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center animate-entrance">
        <div className="md:col-span-8 flex flex-col gap-4 relative z-10">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/pilih-mode')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ivory text-navy font-label text-label-md hover:bg-ivory/90 transition-colors duration-state-change cursor-pointer"
            >
              {user.mode_terakhir === 'offline' ? (
                <Building2 className="w-3.5 h-3.5 text-strawberry shrink-0" aria-hidden="true" />
              ) : (
                <Laptop className="w-3.5 h-3.5 text-navy shrink-0" aria-hidden="true" />
              )}
              <span>
                {user.mode_terakhir === 'offline'
                  ? 'Mode Offline · Sekitar Fasilkom UI'
                  : 'Mode Online · Google Meet & Zoom'}
              </span>
            </button>
            <span className="font-mono text-mono-md text-navy/80">
              Fasilkom UI · Kurikulum Resmi
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-navy text-balance">
              Halo, {firstName}! Siap belajar bareng hari ini?
            </h1>
            <p className="font-body text-body-lg text-light-on-primary-container max-w-prose text-pretty">
              {nextSession
                ? `Kamu punya sesi terdekat ${nextSession.courseNama} pada ${formatIndonesianDate(
                    nextSession.tanggal,
                    true
                  )} pukul ${nextSession.jamMulai} WIB di ${nextSession.lokasi}. Mau buat ruang belajar baru atau gabung dengan teman sejurusan?`
                : 'Pantau jadwal belajarmu, temukan teman satu mata kuliah di Fasilkom UI, atau langsung masuk ruang fokus hening.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('/buat-sesi')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-md bg-strawberry text-light-on-secondary font-label text-label-lg hover:opacity-90 active:scale-[0.98] transition duration-state-change cursor-pointer whitespace-nowrap"
            >
              <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Membuat Sesi</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/join-sesi')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-md bg-navy text-ivory font-label text-label-lg hover:opacity-90 active:scale-[0.98] transition duration-state-change cursor-pointer whitespace-nowrap"
            >
              <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Cari Teman Belajar</span>
            </button>
            {nextSession && (
              <button
                type="button"
                onClick={() => onNavigate(`/sesi/${nextSession.id}`)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 min-h-[44px] rounded-md bg-ivory border border-navy/20 text-navy font-label text-label-lg hover:bg-soft-pink/40 transition duration-state-change cursor-pointer whitespace-nowrap"
              >
                <span>Buka Ruang Sesi</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="hidden md:flex md:col-span-4 justify-end items-center relative z-10">
          <StationeryHeroSvg className="w-52 h-44" />
        </div>
      </section>

      {/* Unread Notification Alert if present */}
      {unreadNotif && (
        <div className="rounded-xl bg-light-tertiary-container border-2 border-dandelion/60 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-entrance">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-dandelion text-on-dandelion flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" aria-hidden="true" />
            </span>
            <p className="font-body text-body-md text-on-dandelion">
              <strong>{unreadNotif.title}:</strong> {unreadNotif.message}
            </p>
          </div>
          {nextSession && (
            <button
              type="button"
              onClick={() => onNavigate(`/sesi/${nextSession.id}`)}
              className="inline-flex items-center justify-center px-4 py-2 min-h-[40px] rounded-md bg-navy text-ivory font-label text-label-md hover:opacity-90 shrink-0 cursor-pointer whitespace-nowrap"
            >
              Buka Ruang
            </button>
          )}
        </div>
      )}

      {/* B. Ringkasan Aktivitasmu (3 Color-Varied Cards: Navy, Dandelion, Strawberry) */}
      <section aria-labelledby="ringkasan-heading" className="flex flex-col gap-4 animate-entrance delay-1">
        <div className="flex items-center justify-between gap-4">
          <h2 id="ringkasan-heading" className="font-headline text-headline-sm text-light-on-surface">
            Ringkasan Aktivitasmu
          </h2>
          <span className="font-mono text-mono-md text-light-on-surface-variant">Pekan Ini</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 items-stretch">
          {/* Card 1: Navy */}
          <article className="bg-navy text-ivory rounded-xl p-6 flex flex-col justify-between gap-4 h-full">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-ivory/90">
                Study Streak &amp; Jam
              </span>
              <span className="w-9 h-9 rounded-lg bg-dandelion text-on-dandelion inline-flex items-center justify-center shrink-0">
                <Flame className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>
            <p className="font-headline text-headline-lg text-ivory tabular-nums">
              {user.streak_hari} Hari · {user.total_jam_belajar}j
            </p>
            <p className="font-body text-body-md text-ivory/85 tabular-nums">
              {activeFocusCount > 0
                ? `${activeFocusCount} mahasiswa aktif belajar pekan ini`
                : 'Siap catat sesi fokus pertamamu'}
            </p>
          </article>

          {/* Card 2: Dandelion */}
          <article className="bg-dandelion text-on-dandelion rounded-xl p-6 flex flex-col justify-between gap-4 h-full">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-on-dandelion">
                Sesi yang Saya Buat
              </span>
              <span className="w-9 h-9 rounded-lg bg-ivory text-navy inline-flex items-center justify-center shrink-0">
                <PenLine className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>
            <p className="font-headline text-headline-lg text-on-dandelion tabular-nums">
              {createdCount} Sesi
            </p>
            <p className="font-body text-body-md text-on-dandelion/90">
              Terbuka untuk teman sejurusan di Fasilkom UI
            </p>
          </article>

          {/* Card 3: Strawberry */}
          <article className="bg-strawberry text-light-on-secondary rounded-xl p-6 flex flex-col justify-between gap-4 h-full">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-ivory">
                Sesi yang Diikuti ({joinedCount})
              </span>
              <span className="w-9 h-9 rounded-lg bg-ivory/20 text-ivory inline-flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" aria-hidden="true" />
              </span>
            </div>
            <p className="font-headline text-title-lg text-ivory leading-snug line-clamp-2">
              {nextSession ? `${nextSession.courseNama} · ${nextSession.jamMulai} WIB` : `${joinedCount} Sesi Aktif`}
            </p>
            <p className="font-body text-body-md text-ivory/90 truncate">
              {nextSession ? nextSession.lokasi : 'Belum ada sesi terjadwal terdekat'}
            </p>
          </article>
        </div>
      </section>

      {/* Drop-in Fokus Sekarang (Body Doubling) + Breakdown Jam per Matkul */}
      <section
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch animate-entrance delay-1"
        aria-label="Fokus instan dan progres mata kuliah"
      >
        <article className="lg:col-span-7 bg-light-surface-container-lowest border-2 border-navy/20 rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {activeFocusCount > 0 ? (
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-light-success-container text-light-on-success-container font-label text-label-md">
                <span className="w-2 h-2 rounded-full bg-light-success" aria-hidden="true" />
                <span className="tabular-nums">
                  {activeFocusCount} Mahasiswa Fasilkom Sedang Fokus
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-pale-shell/60 text-navy font-label text-label-md">
                Ruang Hening Siap Digunakan
              </span>
            )}
            <span className="font-mono text-mono-md text-navy">
              Body Doubling · 25m
            </span>
          </div>

          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-headline-md text-navy">
              Fokus Sekarang (Drop-in Room)
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Malas mulai sendiri? Masuk ruang kerja hening tanpa perlu janjian jadwal—cukup tulis 1 target tugasmu.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onDropInFocusNow}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-md bg-navy text-ivory font-label text-label-lg hover:opacity-90 active:scale-[0.98] transition duration-state-change cursor-pointer whitespace-nowrap"
            >
              <span>Masuk Ruang Hening</span>
            </button>
            <span className="font-label text-label-md text-light-on-surface-variant">
              Tanpa mic · Pomodoro bersama
            </span>
          </div>
        </article>

        <article className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title text-title-lg text-navy">
              Jam per Mata Kuliah
            </h2>
            <span className="font-mono text-mono-md text-strawberry">
              Minggu Ini
            </span>
          </div>

          {courseBreakdown.length === 0 ? (
            <div className="py-4 px-3 rounded-lg bg-light-surface-container-low border border-dashed border-light-outline-variant text-center flex flex-col items-center justify-center gap-1 my-auto">
              <p className="font-label text-label-md text-navy">
                Belum Ada Catatan Fokus
              </p>
              <p className="font-body text-xs text-light-on-surface-variant">
                Statistik jam belajar per mata kuliah akan terisi otomatis saat kamu menyelesaikan Pomodoro.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {courseBreakdown.slice(0, 4).map((item, idx) => (
                <div key={item.courseKode} className="flex flex-col gap-1">
                  <div className="flex justify-between font-label text-label-md text-light-on-surface gap-2">
                    <span className="truncate">{item.courseNama}</span>
                    <span
                      className={`tabular-nums shrink-0 font-mono ${
                        idx % 2 === 0 ? 'text-navy' : 'text-strawberry'
                      }`}
                    >
                      {item.totalHours}j
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className={`h-2.5 rounded-full ${
                        idx % 2 === 0 ? 'bg-navy' : 'bg-strawberry'
                      }`}
                      style={{ width: `${Math.max(8, item.percentageOfMax)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* C. Rekomendasi Sesi Belajar (Two-tone Soft Pink Offline & Pale Shell Online Cards) */}
      <section aria-labelledby="rekomendasi-heading" className="flex flex-col gap-5 animate-entrance delay-2">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-3 h-3 rounded-sm bg-strawberry inline-block shrink-0" aria-hidden="true" />
            <h2 id="rekomendasi-heading" className="font-headline text-headline-sm text-light-on-surface">
              Rekomendasi Sesi Belajar
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/join-sesi')}
            className="px-3.5 py-1.5 rounded-md bg-pale-shell/60 text-navy font-label text-label-lg hover:bg-pale-shell transition-colors duration-state-change shrink-0 cursor-pointer whitespace-nowrap"
          >
            Lihat semua
          </button>
        </div>

        {upcomingSessions.length === 0 ? (
          <div className="bg-light-surface-container-lowest border-2 border-dashed border-navy/25 rounded-xl p-8 text-center flex flex-col items-center gap-3">
            <p className="font-title text-title-md text-navy">
              Belum Ada Sesi Belajar Terjadwal
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
              Belum ada jadwal sesi yang diterbitkan saat ini. Jadilah yang pertama membuat sesi belajar untuk mata kuliahmu!
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/buat-sesi')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-md bg-navy text-ivory font-label text-label-lg hover:opacity-90 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>Buat Sesi Pertama</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            {upcomingSessions.slice(0, 6).map((ses) => {
              const cap = getCapacityStatus(ses.pesertaCount, ses.kapasitasMax);
              const isJoined = joinedSessionIds.includes(ses.id) || ses.hostId === user.uid;
              const isOffline = ses.mode === 'offline';

              return (
                <article
                  key={ses.id}
                  className={`h-full rounded-xl overflow-hidden flex flex-col justify-between card-interactive border-2 ${
                    isOffline
                      ? 'bg-soft-pink/55 border-strawberry/30'
                      : 'bg-pale-shell/40 border-navy/25'
                  }`}
                >
                  <div className="flex flex-col gap-3.5">
                    {/* Top: Mode & Capacity */}
                    <div
                      className={`px-5 py-3 flex items-center justify-between gap-2 ${
                        isOffline ? 'bg-soft-pink-deep/85' : 'bg-pale-shell/80'
                      }`}
                    >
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

                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-mono-md shrink-0 tabular-nums ${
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

                    {/* Main: Course, Time+Duration, Location, Topic */}
                    <div className="px-5 flex flex-col gap-2.5">
                      <div className="flex flex-col gap-0.5">
                        <span
                          className={`font-mono text-xs ${
                            isOffline ? 'text-strawberry' : 'text-navy'
                          }`}
                        >
                          {ses.courseKode} · {ses.tagAkademik}
                        </span>
                        <h3 className="font-headline text-headline-sm text-navy line-clamp-2">
                          {ses.courseNama}
                        </h3>
                      </div>

                      <div className="flex flex-col gap-1">
                        <p
                          className={`inline-flex items-center gap-1.5 font-mono text-mono-md tabular-nums ${
                            isOffline ? 'text-on-soft-pink' : 'text-light-on-primary-container'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {formatIndonesianDate(ses.tanggal, true)} · {ses.jamMulai} WIB ·{' '}
                            {ses.durasiMenit} mnt
                          </span>
                        </p>
                        <p className="inline-flex items-center gap-1.5 font-label text-label-md text-navy min-w-0">
                          {isOffline ? (
                            <MapPin className="w-3.5 h-3.5 text-strawberry shrink-0" aria-hidden="true" />
                          ) : (
                            <Video className="w-3.5 h-3.5 text-navy shrink-0" aria-hidden="true" />
                          )}
                          <span className="truncate">{ses.lokasi}</span>
                        </p>
                      </div>

                      <p
                        className={`font-body text-body-md line-clamp-2 ${
                          isOffline ? 'text-on-soft-pink' : 'text-light-on-primary-container'
                        }`}
                      >
                        {ses.deskripsi}
                      </p>
                    </div>
                  </div>

                  {/* Bottom: Study Vibe, Creator, Action */}
                  <footer
                    className={`px-5 pt-3.5 pb-4 mt-4 border-t flex flex-col gap-3 ${
                      isOffline ? 'border-strawberry/20' : 'border-navy/20'
                    }`}
                  >
                    <span className="inline-flex w-fit items-center gap-1.5 px-2.5 py-1 rounded-md bg-ivory text-navy font-label text-label-md">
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
                          : 'Diskusi, boleh tanya & ngobrol'}
                      </span>
                    </span>

                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-body text-body-md truncate ${
                          isOffline ? 'text-on-soft-pink' : 'text-light-on-primary-container'
                        }`}
                      >
                        Oleh {ses.hostNama}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/sesi/${ses.id}`)}
                          className={`px-3 py-2 min-h-[40px] rounded-lg border bg-ivory text-navy font-label text-label-md transition-colors duration-state-change cursor-pointer whitespace-nowrap ${
                            isOffline
                              ? 'border-strawberry/35 hover:bg-soft-pink/40'
                              : 'border-navy/30 hover:bg-pale-shell/30'
                          }`}
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          disabled={cap.isFull && !isJoined}
                          onClick={() =>
                            isJoined ? onNavigate(`/sesi/${ses.id}`) : onJoinSession(ses)
                          }
                          className={`px-3.5 py-2 min-h-[40px] rounded-lg font-label text-label-lg transition duration-state-change cursor-pointer whitespace-nowrap ${
                            cap.isFull && !isJoined
                              ? 'bg-calendar-empty text-on-calendar-empty cursor-not-allowed'
                              : isJoined
                              ? 'bg-light-success-container text-light-on-success-container hover:opacity-90'
                              : isOffline
                              ? 'bg-strawberry text-light-on-secondary hover:opacity-90'
                              : 'bg-navy text-ivory hover:opacity-90'
                          }`}
                        >
                          {isJoined ? 'Buka Ruang' : cap.isFull ? 'Penuh' : 'Join'}
                        </button>
                      </div>
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
