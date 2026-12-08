import React from 'react';
import {
  BookOpen,
  Building2,
  Clock,
  Layers,
  MapPin,
  MessageSquare,
  Music,
  ShieldCheck,
  Users,
  Video,
  VolumeX,
} from 'lucide-react';
import {
  formatIndonesianDate,
  getCapacityStatus,
  type StudySessionRecord,
} from '../utils/studyLogic';
import { MakaraBadge, RuangBarengBrand } from './BrandMark';

interface LoginPageProps {
  sessions?: StudySessionRecord[];
  isLoggingIn: boolean;
  loginError: string | null;
  onGoogleLogin: () => void;
  onOpenCurriculum: () => void;
}

export function LoginPage({
  sessions = [],
  isLoggingIn,
  loginError,
  onGoogleLogin,
  onOpenCurriculum,
}: LoginPageProps) {
  const liveSessions = sessions
    .filter((s) => !s.isDropIn && s.status !== 'dibatalkan')
    .slice(0, 2);

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12 max-w-6xl mx-auto bg-ivory text-light-on-surface">
      {/* Brand Header */}
      <header className="flex items-center justify-between gap-4 animate-entrance">
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="inline-flex items-center gap-3 focus:outline-none"
        >
          <RuangBarengBrand subtitle="Fasilkom UI" />
        </a>
        <span className="hidden sm:inline-flex items-center gap-2 font-label text-label-md text-navy">
          <MakaraBadge className="w-5 h-5 object-contain shrink-0" />
          <span>Komunitas Belajar Fasilkom UI</span>
        </span>
      </header>

      {/* Main Content */}
      <main className="my-8 lg:my-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left: Welcome Copy & Google @ui.ac.id Sign-In ONLY */}
        <section className="lg:col-span-6 flex flex-col gap-6 animate-entrance">
          <div className="flex flex-col gap-4">
            <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-navy text-balance">
              Belajar bareng teman Fasilkom, biar makin paham dan seru!
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
              RuangBareng mempertemukan mahasiswa Fasilkom UI untuk belajar, berdiskusi, dan berkembang bersama berdasarkan mata kuliah, topik, jadwal, dan suasana belajar pilihanmu.
            </p>
          </div>

          <article className="bg-light-surface-container-lowest border-2 border-light-outline-variant rounded-xl p-6 sm:p-8 flex flex-col gap-5 max-w-md shadow-xs">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-headline-sm text-navy">
                Yuk, Masuk Dulu
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Buat sesi belajar baru atau gabung dengan teman sejurusan dan lintas angkatan.
              </p>
            </div>

            {loginError && (
              <div
                role="alert"
                className="p-3.5 rounded-md bg-light-error-container border border-light-error/30 text-light-on-error-container font-body text-body-md"
              >
                {loginError}
              </div>
            )}

            <div className="flex flex-col gap-3">
              <button
                type="button"
                disabled={isLoggingIn}
                onClick={onGoogleLogin}
                data-testid="google-ui-login-button"
                className="w-full inline-flex items-center justify-center gap-3 px-5 py-3 min-h-[48px] rounded-md bg-strawberry text-ivory font-label text-label-lg hover:opacity-90 active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-strawberry transition-opacity duration-state-change ease-state-change cursor-pointer disabled:opacity-70 whitespace-nowrap"
              >
                <span className="w-7 h-7 rounded-sm bg-white inline-flex items-center justify-center shrink-0 shadow-2xs">
                  <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
                    />
                  </svg>
                </span>
                <span>{isLoggingIn ? 'Menghubungkan Akun...' : 'Masuk dengan Google (@ui.ac.id)'}</span>
              </button>
            </div>

            <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-pale-shell/40 border border-navy/15 text-light-on-surface">
              <ShieldCheck
                className="w-5 h-5 text-navy mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <p className="font-body text-body-md">
                Platform ini hanya dapat diakses oleh mahasiswa UI menggunakan akun Google{' '}
                <span className="font-mono text-mono-md font-semibold text-navy">
                  @ui.ac.id
                </span>
                . Identitas profil disimpan otomatis setelah login pertama.
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenCurriculum}
              className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 min-h-[44px] rounded-md bg-ivory border border-light-outline-variant text-navy font-label text-label-md hover:bg-pale-shell/35 transition-colors duration-state-change cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Lihat Kurikulum (SI · IK · KA)</span>
            </button>
          </article>
        </section>

        {/* Right: Real Live Sessions or Clean Workspace Modes Overview */}
        <section className="lg:col-span-6 animate-entrance anim-delay-1">
          <div className="bg-pale-shell/40 border-2 border-navy/15 rounded-xl p-6 sm:p-8 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="px-3 py-1 rounded-md bg-dandelion text-on-dandelion font-label text-label-md">
                {liveSessions.length > 0 ? 'Sesi Aktif Hari Ini' : 'Ekosistem Belajar Fasilkom UI'}
              </span>
              <span className="font-mono text-mono-md text-light-on-surface-variant">
                Fasilkom UI
              </span>
            </div>

            {liveSessions.length > 0 ? (
              liveSessions.map((ses) => {
                const isOffline = ses.mode === 'offline';
                const cap = getCapacityStatus(ses.pesertaCount, ses.kapasitasMax);
                return (
                  <article
                    key={ses.id}
                    className={`rounded-xl overflow-hidden flex flex-col border-2 ${
                      isOffline
                        ? 'bg-soft-pink/55 border-strawberry/30'
                        : 'bg-pale-shell/40 border-navy/25'
                    }`}
                  >
                    <div
                      className={`px-4 py-2.5 flex items-center justify-between gap-2 ${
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
                        className={`px-2.5 py-0.5 rounded-full font-mono text-mono-md tabular-nums ${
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
                    <div className="p-4 flex flex-col gap-2">
                      <h3 className="font-headline text-headline-sm text-navy">
                        {ses.courseNama}
                      </h3>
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
                      <p className="inline-flex items-center gap-1.5 font-label text-label-md text-navy truncate">
                        {isOffline ? (
                          <MapPin className="w-3.5 h-3.5 text-strawberry shrink-0" aria-hidden="true" />
                        ) : (
                          <Video className="w-3.5 h-3.5 text-navy shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">{ses.lokasi}</span>
                      </p>
                      <div
                        className={`pt-2 border-t flex items-center justify-between gap-2 ${
                          isOffline ? 'border-strawberry/20' : 'border-navy/20'
                        }`}
                      >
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
                              : 'Diskusi, boleh tanya'}
                          </span>
                        </span>
                        <span
                          className={`font-body text-body-md truncate ${
                            isOffline ? 'text-on-soft-pink' : 'text-light-on-primary-container'
                          }`}
                        >
                          Oleh {ses.hostNama}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="flex flex-col gap-3">
                <article className="bg-light-surface-container-lowest border border-navy/20 rounded-xl p-5 flex items-start gap-4">
                  <span className="w-11 h-11 rounded-lg bg-soft-pink text-strawberry inline-flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline text-title-lg text-navy">
                      Offline di Kampus Fasilkom
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Koordinasi meja belajar tatap muka di Gedung Baru &amp; Lama Fasilkom UI, Perpustakaan UI, Kylau, atau Pndar lengkap dengan titik Google Maps.
                    </p>
                  </div>
                </article>

                <article className="bg-light-surface-container-lowest border border-navy/20 rounded-xl p-5 flex items-start gap-4">
                  <span className="w-11 h-11 rounded-lg bg-pale-shell text-navy inline-flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline text-title-lg text-navy">
                      Ruang Fokus &amp; Active Recall
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Pomodoro timer tersinkronisasi, target belajar harian, Concept Poll kelas, serta antrean Feynman Teach-Back 5 menit.
                    </p>
                  </div>
                </article>

                <article className="bg-light-surface-container-lowest border border-navy/20 rounded-xl p-5 flex items-start gap-4">
                  <span className="w-11 h-11 rounded-lg bg-dandelion/45 text-on-dandelion inline-flex items-center justify-center shrink-0">
                    <Layers className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="font-headline text-title-lg text-navy">
                      Selaras dengan Kurikulum Resmi Fasilkom UI
                    </h3>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Mencakup mata kuliah wajib dan pilihan untuk prodi Sistem Informasi, Ilmu Komputer, dan Kecerdasan Artifisial.
                    </p>
                  </div>
                </article>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="pt-4 border-t border-light-outline-variant flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 font-body text-body-md text-light-on-surface-variant">
          <MakaraBadge className="w-4 h-4 object-contain shrink-0" />
          <span>RuangBareng Fasilkom UI · Nggak harus jago buat belajar bareng</span>
        </div>
        <p className="font-label text-label-md text-light-on-surface-variant">
          Fasilkom UI · Perpustakaan UI · Kylau · Pndar · Online
        </p>
      </footer>
    </div>
  );
}

