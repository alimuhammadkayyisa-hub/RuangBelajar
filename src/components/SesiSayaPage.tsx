import React from 'react';
import {
  Brain,
  Building2,
  Clock,
  ExternalLink,
  LogOut,
  MapPin,
  MessageSquare,
  Music,
  PenLine,
  PlusCircle,
  Users,
  Video,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  buildOfflineSessionMapsUrl,
  formatIndonesianDate,
  getCapacityStatus,
  type SpacedReviewItem,
  type StudySessionRecord,
} from '../utils/studyLogic';
import type { RoutePath } from './types';

interface SesiSayaPageProps {
  createdSessions: StudySessionRecord[];
  joinedSessions: StudySessionRecord[];
  spacedReviews: SpacedReviewItem[];
  onNavigate: (route: RoutePath) => void;
  onCancelSession: (sessionId: string) => void;
  onLeaveSession: (sessionId: string) => void;
  onQuickCreateSpacedReview: (
    courseKode: string,
    courseNama: string,
    topik: string
  ) => void;
}

export function SesiSayaPage({
  createdSessions,
  joinedSessions,
  spacedReviews,
  onNavigate,
  onCancelSession,
  onLeaveSession,
  onQuickCreateSpacedReview,
}: SesiSayaPageProps) {
  return (
    <div className="max-w-5xl mx-auto flex flex-col gap-8">
      {/* Pale Shell Header Banner */}
      <header className="relative overflow-hidden bg-pale-shell/60 border-2 border-navy/20 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-entrance">
        <div className="flex flex-col gap-1 relative z-10">
          <h1 className="font-headline text-headline-lg text-navy">
            Sesi Saya
          </h1>
          <p className="font-body text-body-lg text-light-on-primary-container">
            Kelola sesi belajar yang kamu buat dan pantau jadwal sesi yang sedang kamu ikuti.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/buat-sesi')}
          className="relative z-10 inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-md bg-strawberry text-light-on-secondary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Buat Sesi Baru</span>
        </button>
      </header>

      {/* Kategori 1: Sesi yang Saya Buat */}
      <section
        className="flex flex-col gap-4 animate-entrance delay-1"
        aria-labelledby="dibuat-heading"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <PenLine className="w-5 h-5 text-navy shrink-0" aria-hidden="true" />
            <h2 id="dibuat-heading" className="font-headline text-headline-sm text-light-on-surface">
              Sesi yang Saya Buat ({createdSessions.length})
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full bg-pale-shell/60 text-navy font-mono text-mono-md tabular-nums">
            Host
          </span>
        </div>

        {createdSessions.length === 0 ? (
          <div className="bg-light-surface-container-lowest border-2 border-dashed border-navy/25 rounded-xl p-6 text-center flex flex-col items-center gap-2.5">
            <p className="font-title text-title-md text-navy">
              Belum Ada Sesi yang Kamu Buat
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
              Buat sesi belajar pertamamu untuk mengundang teman seangkatan belajar bareng.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/buat-sesi')}
              className="mt-1 px-4 py-2 min-h-[40px] rounded-md bg-navy text-ivory font-label text-label-md hover:opacity-90 cursor-pointer"
            >
              Buat Sesi Belajar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {createdSessions.map((ses) => {
              const isOffline = ses.mode === 'offline';
              const cap = getCapacityStatus(ses.pesertaCount, ses.kapasitasMax);
              return (
                <article
                  key={ses.id}
                  className={`rounded-xl overflow-hidden flex flex-col justify-between h-full card-interactive border-2 ${
                    isOffline
                      ? 'bg-soft-pink/55 border-strawberry/30'
                      : 'bg-pale-shell/40 border-navy/25'
                  }`}
                >
                  <div className="flex flex-col gap-3.5">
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
                        <span>{isOffline ? 'Offline · Pembuat Sesi' : 'Online · Pembuat Sesi'}</span>
                      </span>
                      <span
                        className={`px-3 py-1 rounded-full font-mono text-mono-md shrink-0 tabular-nums ${
                          cap.badgeVariant === 'danger'
                            ? 'bg-light-error-container text-light-on-error-container'
                            : cap.badgeVariant === 'warning'
                            ? 'bg-light-warning-container text-light-on-warning-container'
                            : 'bg-light-success-container text-light-on-success-container'
                        }`}
                      >
                        {ses.pesertaCount}/{ses.kapasitasMax}
                      </span>
                    </div>

                    <div className="px-5 flex flex-col gap-2.5">
                      <div className="flex flex-col gap-0.5">
                        <span
                          className={`font-mono text-xs ${
                            isOffline ? 'text-strawberry' : 'text-navy'
                          }`}
                        >
                          {ses.courseKode} · {ses.tagAkademik}
                        </span>
                        <h3 className="font-headline text-headline-sm text-navy">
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
                        <p className="inline-flex items-center gap-1.5 font-label text-label-md text-navy">
                          {isOffline ? (
                            <MapPin className="w-3.5 h-3.5 text-strawberry shrink-0" aria-hidden="true" />
                          ) : (
                            <Video className="w-3.5 h-3.5 text-navy shrink-0" aria-hidden="true" />
                          )}
                          <span>{ses.lokasi}</span>
                        </p>
                      </div>

                      <p
                        className={`font-body text-body-md ${
                          isOffline ? 'text-on-soft-pink' : 'text-light-on-primary-container'
                        }`}
                      >
                        {ses.deskripsi}
                      </p>
                    </div>
                  </div>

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
                          : 'Diskusi, boleh tanya dan ngobrol'}
                      </span>
                    </span>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/sesi/${ses.id}`)}
                        className={`px-4 py-2 min-h-[42px] rounded-md font-label text-label-lg hover:opacity-90 transition cursor-pointer whitespace-nowrap ${
                          isOffline ? 'bg-strawberry text-light-on-secondary' : 'bg-navy text-ivory'
                        }`}
                      >
                        Buka Ruang Sesi
                      </button>
                      <button
                        type="button"
                        onClick={() => onCancelSession(ses.id)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-md bg-light-error-container text-light-on-error-container font-label text-label-lg hover:bg-light-error hover:text-light-on-error transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Batalkan Sesi</span>
                      </button>
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Kategori 2: Sesi yang Saya Ikuti */}
      <section
        className="flex flex-col gap-4 animate-entrance delay-2"
        aria-labelledby="diikuti-heading"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-strawberry shrink-0" aria-hidden="true" />
            <h2 id="diikuti-heading" className="font-headline text-headline-sm text-light-on-surface">
              Sesi yang Saya Ikuti ({joinedSessions.length})
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full bg-soft-pink text-on-soft-pink font-mono text-mono-md tabular-nums">
            Peserta
          </span>
        </div>

        {joinedSessions.length === 0 ? (
          <div className="bg-light-surface-container-lowest border-2 border-dashed border-strawberry/25 rounded-xl p-6 text-center flex flex-col items-center gap-2.5">
            <p className="font-title text-title-md text-navy">
              Kamu Belum Mengikuti Sesi Lain
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
              Jelajahi kalender jadwal belajar di menu Cari Teman untuk bergabung dengan teman seangkatan.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/join-sesi')}
              className="mt-1 px-4 py-2 min-h-[40px] rounded-md bg-strawberry text-light-on-secondary font-label text-label-md hover:opacity-90 cursor-pointer"
            >
              Cari Sesi Belajar
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            {joinedSessions.map((ses) => {
              const isOffline = ses.mode === 'offline';
              return (
                <article
                  key={ses.id}
                  className={`rounded-xl overflow-hidden flex flex-col justify-between h-full card-interactive border-2 ${
                    isOffline
                      ? 'bg-soft-pink/55 border-strawberry/30'
                      : 'bg-pale-shell/40 border-navy/25'
                  }`}
                >
                  <div className="flex flex-col gap-3.5">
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
                      <span className="px-3 py-1 rounded-full bg-light-success-container text-light-on-success-container font-mono text-mono-md shrink-0 tabular-nums">
                        {ses.pesertaCount}/{ses.kapasitasMax}
                      </span>
                    </div>

                    <div className="px-5 flex flex-col gap-2.5">
                      <div className="flex flex-col gap-0.5">
                        <span
                          className={`font-mono text-xs ${
                            isOffline ? 'text-strawberry' : 'text-navy'
                          }`}
                        >
                          {ses.courseKode} · {ses.tagAkademik}
                        </span>
                        <h3 className="font-headline text-headline-sm text-navy">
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
                        <p className="inline-flex items-center gap-1.5 font-label text-label-md text-navy">
                          {isOffline ? (
                            <MapPin className="w-3.5 h-3.5 text-strawberry shrink-0" aria-hidden="true" />
                          ) : (
                            <Video className="w-3.5 h-3.5 text-navy shrink-0" aria-hidden="true" />
                          )}
                          <span>{ses.lokasi}</span>
                        </p>
                        {isOffline && (
                          <a
                            href={buildOfflineSessionMapsUrl(ses)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-label text-label-md text-navy hover:underline pt-0.5"
                          >
                            <span>Buka Titik di Google Maps</span>
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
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
                    </div>
                  </div>

                  <footer
                    className={`px-5 pt-3.5 pb-4 mt-4 border-t flex flex-col gap-3 ${
                      isOffline ? 'border-strawberry/20' : 'border-navy/20'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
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
                      <span
                        className={`font-body text-body-md ${
                          isOffline ? 'text-on-soft-pink' : 'text-light-on-primary-container'
                        }`}
                      >
                        Oleh {ses.hostNama}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/sesi/${ses.id}`)}
                        className={`flex-1 inline-flex items-center justify-center px-4 py-2 min-h-[42px] rounded-lg font-label text-label-lg hover:opacity-90 transition cursor-pointer whitespace-nowrap ${
                          isOffline ? 'bg-strawberry text-light-on-secondary' : 'bg-navy text-ivory'
                        }`}
                      >
                        Masuk Ruang
                      </button>
                      <button
                        type="button"
                        onClick={() => onLeaveSession(ses.id)}
                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-lg border bg-ivory text-light-error font-label text-label-lg hover:bg-light-error-container transition-colors cursor-pointer whitespace-nowrap ${
                          isOffline ? 'border-strawberry/35' : 'border-navy/30'
                        }`}
                      >
                        <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Keluar dari Sesi</span>
                      </button>
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Kategori 3: Pengingat Spaced Review (H+1 / H+3 / H+7) */}
      <section
        className="flex flex-col gap-4 animate-entrance delay-3"
        aria-label="Pengingat Spaced Review"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Brain className="w-5 h-5 text-navy shrink-0" aria-hidden="true" />
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Waktunya Spaced Review
            </h2>
          </div>
          <span className="px-3 py-1 rounded-full bg-dandelion text-on-dandelion font-label text-label-md">
            Rekomendasi H+1 / H+3 / H+7
          </span>
        </div>

        {spacedReviews.length === 0 ? (
          <div className="bg-light-surface-container-lowest border border-dashed border-light-outline-variant rounded-xl p-6 text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              Belum ada topik yang perlu di-review saat ini. Ikuti atau buat sesi belajar untuk mencatat progres retensi materi otomatis!
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {spacedReviews.map((item) => (
              <article
                key={item.logId}
                className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-mono-md text-navy">
                    {item.courseKode} · Interval {item.intervalLabel} ({item.daysAgo} Hari Lalu)
                  </span>
                  <h3 className="font-title text-title-lg text-navy">
                    Review {item.courseNama} — {item.topik}
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Mengulang materi pada {item.intervalLabel} (dipelajari {item.tanggalBelajar}) membantu mempertahankan retensi hingga 90%.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onQuickCreateSpacedReview(
                      item.courseKode,
                      item.courseNama,
                      item.topik
                    )
                  }
                  className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 min-h-[44px] rounded-md bg-navy text-ivory font-label text-label-lg hover:opacity-90 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  Buat Sesi Review 30m
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
