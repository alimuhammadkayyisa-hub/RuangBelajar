import React, { useState, useEffect } from 'react';
import type { JurusanCode } from '../data/courses';
import type { SessionMode } from '../utils/studyLogic';

export interface ProfileFormValues {
  nama: string;
  prodi: JurusanCode;
  angkatan: number;
  mode_terakhir: SessionMode;
}

interface OnboardingProfileModalProps {
  isOpen: boolean;
  isFirstTimeOnboarding: boolean;
  userEmail: string;
  initialValues: ProfileFormValues;
  onSave: (values: ProfileFormValues) => Promise<void> | void;
  onClose?: () => void;
}

const PRODI_OPTIONS: Array<{
  code: JurusanCode;
  title: string;
  tag: string;
}> = [
  {
    code: 'IK',
    title: 'Ilmu Komputer',
    tag: 'Computer Science',
  },
  {
    code: 'SI',
    title: 'Sistem Informasi',
    tag: 'Information Systems',
  },
  {
    code: 'AI',
    title: 'Kecerdasan Artifisial',
    tag: 'Artificial Intelligence (KA)',
  },
];

const ANGKATAN_YEARS = [2021, 2022, 2023, 2024, 2025, 2026];

export function OnboardingProfileModal({
  isOpen,
  isFirstTimeOnboarding,
  userEmail,
  initialValues,
  onSave,
  onClose,
}: OnboardingProfileModalProps) {
  const [nama, setNama] = useState(initialValues.nama);
  const [prodi, setProdi] = useState<JurusanCode>(initialValues.prodi);
  const [angkatan, setAngkatan] = useState<number>(initialValues.angkatan);
  const [modeTerakhir, setModeTerakhir] = useState<SessionMode>(initialValues.mode_terakhir);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setNama(initialValues.nama);
      setProdi(initialValues.prodi);
      setAngkatan(initialValues.angkatan);
      setModeTerakhir(initialValues.mode_terakhir);
      setError(null);
    }
  }, [isOpen, initialValues]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedNama = nama.trim();
    if (trimmedNama.length < 2) {
      setError('Nama lengkap wajib diisi minimal 2 karakter.');
      return;
    }
    if (angkatan < 2018 || angkatan > 2030) {
      setError('Pilih tahun angkatan yang valid.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        nama: trimmedNama,
        prodi,
        angkatan,
        mode_terakhir: modeTerakhir,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/65 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-profile-title"
    >
      <div className="w-full max-w-xl bg-light-surface-lowest border border-light-outline-variant rounded-2xl shadow-2xl overflow-hidden animate-modal-spring my-auto">
        {/* Clean Co-Branded Header */}
        <div className="bg-light-primary text-white px-6 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="logo-brand-shell rounded-xl bg-white px-2.5 py-1 flex items-center justify-center shrink-0">
              <img
                src="/assets/aistudio/RuangBareng_Education_Logo_0d6c84da.png"
                alt="RuangBareng Belajar Bersama Lebih Bermakna"
                className="logo-brand-img h-9 sm:h-10 w-auto object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <h2
                id="onboarding-profile-title"
                className="font-display font-bold text-lg sm:text-xl tracking-tight"
              >
                {isFirstTimeOnboarding ? 'Profil Mahasiswa' : 'Edit Profil'}
              </h2>
              <p className="font-mono text-xs text-light-primary-container">
                {userEmail}
              </p>
            </div>
          </div>
          {!isFirstTimeOnboarding && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog edit profil"
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              Tutup
            </button>
          )}
        </div>

        {/* Abstracted High-Signal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-light-secondary-container border border-light-secondary/30 text-light-on-secondary-container text-xs font-medium"
            >
              {error}
            </div>
          )}

          {/* Nama Lengkap */}
          <div>
            <label
              htmlFor="input-profil-nama"
              className="block font-label font-semibold text-xs text-light-on-surface mb-1.5"
            >
              Nama Lengkap
            </label>
            <input
              id="input-profil-nama"
              type="text"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Nama lengkap mahasiswa"
              required
              className="w-full px-3.5 py-2.5 rounded-xl bg-light-surface border border-light-outline-variant font-body text-sm text-light-on-surface focus:outline-hidden focus:border-light-primary transition-colors"
            />
          </div>

          {/* Jurusan / Program Studi */}
          <div>
            <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
              Program Studi
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {PRODI_OPTIONS.map((item) => {
                const selected = prodi === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setProdi(item.code)}
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer card-interactive ${
                      selected
                        ? 'bg-light-primary-container/70 border-light-primary shadow-2xs'
                        : 'bg-light-surface border-light-outline-variant hover:bg-light-surface-low'
                    }`}
                  >
                    <span className="font-mono text-xs font-bold text-light-primary block mb-0.5">
                      {item.code}
                    </span>
                    <div className="font-headline font-bold text-sm text-light-on-surface">
                      {item.title}
                    </div>
                    <div className="font-mono text-[11px] text-light-on-surface-variant mt-0.5">
                      {item.tag}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Angkatan */}
          <div>
            <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
              Angkatan
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {ANGKATAN_YEARS.map((year) => {
                const selected = angkatan === year;
                return (
                  <button
                    key={year}
                    type="button"
                    onClick={() => setAngkatan(year)}
                    className={`py-2 px-3 rounded-xl border font-mono text-xs font-bold tabular-nums transition-all cursor-pointer ${
                      selected
                        ? 'bg-light-primary text-white border-light-primary shadow-2xs'
                        : 'bg-light-surface text-light-on-surface border-light-outline-variant hover:bg-light-surface-low'
                    }`}
                  >
                    {year}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode Belajar */}
          <div>
            <label className="block font-label font-semibold text-xs text-light-on-surface mb-1.5">
              Mode Belajar Utama
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setModeTerakhir('offline')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  modeTerakhir === 'offline'
                    ? 'bg-light-primary-container/70 border-light-primary'
                    : 'bg-light-surface border-light-outline-variant hover:bg-light-surface-low'
                }`}
              >
                <div className="font-headline font-bold text-xs sm:text-sm text-light-on-surface">
                  Offline Kampus
                </div>
                <div className="text-[11px] text-light-on-surface-variant mt-0.5">
                  Gedbar · Gedbarbar · Perpus
                </div>
              </button>
              <button
                type="button"
                onClick={() => setModeTerakhir('online')}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  modeTerakhir === 'online'
                    ? 'bg-light-primary-container/70 border-light-primary'
                    : 'bg-light-surface border-light-outline-variant hover:bg-light-surface-low'
                }`}
              >
                <div className="font-headline font-bold text-xs sm:text-sm text-light-on-surface">
                  Online Virtual
                </div>
                <div className="text-[11px] text-light-on-surface-variant mt-0.5">
                  Google Meet · Zoom · Discord
                </div>
              </button>
            </div>
          </div>

          {/* Footer Action */}
          <div className="pt-3 border-t border-light-outline-variant flex items-center justify-between gap-3">
            <span className="font-mono text-xs text-light-on-surface-variant">
              {nama || 'Mahasiswa'} · {prodi} &apos;{String(angkatan).slice(-2)}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-light-primary hover:bg-light-on-primary-container text-white font-label font-semibold text-xs sm:text-sm transition-all cursor-pointer btn-magnetic whitespace-nowrap"
            >
              {saving ? 'Menyimpan...' : 'Simpan & Lanjutkan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
