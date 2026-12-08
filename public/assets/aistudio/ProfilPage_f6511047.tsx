import React, { useRef } from 'react';
import {
  Camera,
  Download,
  LogOut,
  Pencil,
  ShieldCheck,
} from 'lucide-react';
import { JURUSAN_MAP } from '../data/courses';
import {
  buildHeatmap14Days,
  getTodayWibDateString,
  type StudyLogRecord,
} from '../utils/studyLogic';
import { processProfileImageFile } from './OnboardingProfileModal';
import {
  getUserInitials,
  type FavoritePartnerItem,
  type RoutePath,
  type UserAccount,
} from './types';

interface ProfilPageProps {
  user: UserAccount;
  studyLogs: StudyLogRecord[];
  completedSessionsCount: number;
  favoritePartners: FavoritePartnerItem[];
  motionMode: 'full' | 'reduced' | 'minimal';
  onChangeMotionMode: (mode: 'full' | 'reduced' | 'minimal') => void;
  onOpenEditProfile: () => void;
  onUpdateProfilePhoto?: (photoUrl: string) => void;
  onExportData: () => void;
  onLogout: () => void;
  onInvitePartner: (partnerName: string) => void;
  onNavigate: (route: RoutePath) => void;
}

export function ProfilPage({
  user,
  studyLogs,
  completedSessionsCount,
  favoritePartners,
  motionMode,
  onChangeMotionMode,
  onOpenEditProfile,
  onUpdateProfilePhoto,
  onExportData,
  onLogout,
  onInvitePartner,
  onNavigate,
}: ProfilPageProps) {
  const heatmapCells = buildHeatmap14Days(studyLogs, getTodayWibDateString());
  const initials = getUserInitials(user.nama);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const prodiTitle =
    user.prodi === 'SI'
      ? 'Sistem Informasi'
      : user.prodi === 'AI'
      ? 'Kecerdasan Artifisial'
      : 'Ilmu Komputer';

  const handleQuickPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateProfilePhoto) return;
    try {
      const dataUrl = await processProfileImageFile(file);
      onUpdateProfilePhoto(dataUrl);
    } catch {
      // Handled via edit modal or toast
    }
  };

  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-6">
      <header className="flex flex-col gap-1 animate-entrance">
        <h1 className="font-headline text-headline-lg text-navy">
          Profil Mahasiswa
        </h1>
        <p className="font-body text-body-lg text-light-on-surface-variant">
          Informasi akun Google resmi Universitas Indonesia (@ui.ac.id) yang terhubung dengan RuangBareng.
        </p>
      </header>

      {/* Pale Shell Identity Hero Card */}
      <article className="relative overflow-hidden bg-pale-shell/65 border-2 border-navy/20 rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-6 animate-entrance delay-1">
        <div className="relative shrink-0 z-10">
          <div className="w-20 h-20 rounded-full bg-navy text-ivory font-display font-bold text-2xl flex items-center justify-center border-2 border-dandelion overflow-hidden">
            {user.photoUrl ? (
              <img
                src={user.photoUrl}
                alt={user.nama}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{initials}</span>
            )}
          </div>
          {onUpdateProfilePhoto && (
            <>
              <input
                ref={photoInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={handleQuickPhotoUpload}
                data-testid="profil-page-photo-input"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                title="Upload Foto Profil (.jpg, .png, .webp)"
                aria-label="Upload Foto Profil (.jpg, .png, .webp)"
                className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-dandelion text-on-dandelion border-2 border-navy flex items-center justify-center shadow-sm hover:scale-105 transition-transform cursor-pointer"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
        <div className="flex flex-col gap-1.5 relative z-10 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-headline text-headline-md text-navy">
              {user.nama}
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-dandelion text-on-dandelion font-label text-label-md font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Akun UI Terverifikasi</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-soft-pink text-on-soft-pink font-label text-label-md font-semibold tabular-nums">
              <span>Tutor Sebaya · {user.helpful_count} Helpful</span>
            </span>
          </div>
          <p className="font-mono text-mono-md text-light-on-primary-container truncate">
            {user.email}
          </p>
          {onUpdateProfilePhoto && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-ivory/90 hover:bg-ivory border border-navy/20 text-navy font-label text-xs font-semibold cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{user.photoUrl ? 'Ganti Foto Profil (.jpg/.png)' : 'Upload Foto Profil (.jpg/.png)'}</span>
              </button>
            </div>
          )}
        </div>
      </article>

      {/* Elevated White Account Details Card */}
      <article className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 sm:p-8 flex flex-col gap-5 shadow-xs animate-entrance delay-1">
        <h2 className="font-headline text-headline-sm text-navy">
          Informasi Akun
        </h2>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="flex flex-col gap-1">
            <dt className="font-label text-label-md text-light-on-surface-variant">
              Fakultas
            </dt>
            <dd className="font-body text-body-lg text-light-on-surface">
              Fakultas Ilmu Komputer (Fasilkom UI)
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-label text-label-md text-light-on-surface-variant">
              Program Studi
            </dt>
            <dd className="font-body text-body-lg text-light-on-surface">
              {prodiTitle} ({user.prodi}) · Angkatan {user.angkatan}
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-label text-label-md text-light-on-surface-variant">
              Domain Akademik
            </dt>
            <dd className="font-mono text-mono-md text-navy tabular-nums">
              @ui.ac.id Terverifikasi
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="font-label text-label-md text-light-on-surface-variant">
              Mode Belajar Utama
            </dt>
            <dd className="font-body text-body-lg text-light-on-surface">
              {user.mode_terakhir === 'offline'
                ? 'Offline (Kampus UI & Sekitarnya)'
                : 'Online (Google Meet / Zoom)'}
            </dd>
          </div>
        </dl>

        <div className="pt-4 border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-4">
          <span className="font-body text-body-md text-light-on-surface-variant">
            Ingin mengganti mode belajar default atau membuka Konsol AI?
          </span>
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/admin-ai')}
              className="font-label text-label-lg text-navy hover:underline cursor-pointer shrink-0"
            >
              Monitoring AI
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/pilih-mode')}
              className="font-label text-label-lg text-navy hover:underline cursor-pointer shrink-0"
            >
              Ubah Mode
            </button>
          </div>
        </div>

        {/* Profile Edit, UU PDP Export & Logout Actions */}
        <div className="pt-4 border-t border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-md bg-navy text-ivory font-label text-label-lg hover:opacity-95 transition duration-state-change ease-state-change cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Edit Profil</span>
            </button>
            <button
              type="button"
              onClick={onExportData}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-md bg-ivory border-2 border-navy/20 text-navy font-label text-label-md font-semibold hover:bg-pale-shell/35 transition duration-state-change ease-state-change cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Ekspor Data (UU PDP)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-md bg-light-error-container text-light-on-error-container font-label text-label-lg hover:bg-strawberry hover:text-ivory transition duration-state-change ease-state-change cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Keluar dari Akun</span>
          </button>
        </div>
      </article>

      {/* Motion & Accessibility Bar */}
      <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs animate-entrance delay-1">
        <div>
          <h2 className="font-headline text-title-md text-navy">
            Intensitas Animasi Antarmuka
          </h2>
          <p className="font-body text-xs text-light-on-surface-variant">
            Sesuaikan animasi antarmuka untuk kenyamanan visual atau hemat baterai.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-ivory rounded-lg border border-light-outline-variant shrink-0">
          {(
            [
              { id: 'full', label: 'Penuh' },
              { id: 'reduced', label: 'Dikurangi' },
              { id: 'minimal', label: 'Minimal' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeMotionMode(m.id)}
              className={`px-3 py-1.5 rounded-md font-label text-label-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                motionMode === m.id
                  ? 'bg-navy text-ivory'
                  : 'text-light-on-surface-variant hover:text-navy'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </section>

      {/* Study Stats & Favorite Partners */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch animate-entrance delay-2">
        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 flex flex-col gap-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-headline-md text-navy">
              Statistik Belajar
            </h2>
            <span className="font-label text-label-md text-navy font-semibold">
              Heatmap 14 Hari
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-lg bg-navy text-ivory flex flex-col gap-0.5">
              <span className="font-headline text-headline-md tabular-nums">
                {completedSessionsCount}
              </span>
              <span className="font-label text-label-md text-pale-shell">Sesi Aktif</span>
            </div>
            <div className="p-3 rounded-lg bg-dandelion text-on-dandelion flex flex-col gap-0.5">
              <span className="font-headline text-headline-md tabular-nums">
                {user.streak_hari}
              </span>
              <span className="font-label text-label-md">Hari Streak</span>
            </div>
            <div className="p-3 rounded-lg bg-soft-pink text-on-soft-pink flex flex-col gap-0.5">
              <span className="font-headline text-headline-md tabular-nums">
                {user.total_jam_belajar}j
              </span>
              <span className="font-label text-label-md">Total Jam</span>
            </div>
          </div>

          <div
            className="grid grid-cols-7 gap-1.5 pt-1"
            aria-label="Heatmap konsistensi belajar 14 hari"
          >
            {heatmapCells.map((cell) => {
              const colorClass =
                cell.intensity === 3
                  ? 'bg-navy'
                  : cell.intensity === 2
                  ? 'bg-navy/70'
                  : cell.intensity === 1
                  ? 'bg-pale-shell'
                  : 'bg-light-surface-container';
              return (
                <span
                  key={cell.dateStr}
                  title={`${cell.dateStr}: ${cell.totalMinutes} menit fokus`}
                  className={`h-4 rounded-sm ${colorClass}`}
                />
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-light-on-surface-variant">
            <span>14 hari terakhir</span>
            <span>{studyLogs.length > 0 ? 'Aktif tercatat' : 'Belum ada log fokus'}</span>
          </div>
        </article>

        <article className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 flex flex-col gap-4 shadow-xs">
          <h2 className="font-headline text-headline-md text-navy">
            Partner Favorit ({favoritePartners.length})
          </h2>

          {favoritePartners.length === 0 ? (
            <div className="my-auto p-5 rounded-lg bg-light-surface-container-low border border-dashed border-light-outline-variant text-center">
              <p className="font-title text-sm text-navy mb-1">
                Belum Ada Partner Favorit
              </p>
              <p className="font-body text-xs text-light-on-surface-variant">
                Klik ikon bintang pada daftar peserta di ruang belajar untuk menyimpan partner favoritmu.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {favoritePartners.map((partner, idx) => (
                <li
                  key={partner.id}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full font-label text-label-md font-bold flex items-center justify-center shrink-0 ${
                        idx % 2 === 0
                          ? 'bg-soft-pink text-strawberry'
                          : 'bg-pale-shell text-navy'
                      }`}
                    >
                      {partner.initials}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-label-lg text-light-on-surface truncate">
                        {partner.nama}
                      </span>
                      <span className="font-body text-body-md text-light-on-surface-variant truncate">
                        {partner.prodiLabel}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInvitePartner(partner.nama)}
                    className="px-3 py-1.5 rounded-md bg-pale-shell/60 text-navy font-label text-label-md font-semibold hover:bg-navy hover:text-ivory transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Ajak Belajar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>
    </div>
  );
}
