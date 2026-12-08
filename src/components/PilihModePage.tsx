import React from 'react';
import { ArrowRight, Building2, CheckCircle2, Video } from 'lucide-react';
import { JURUSAN_MAP } from '../data/courses';
import type { SessionMode } from '../utils/studyLogic';
import { MakaraBadge, RuangBarengLogoSvg } from './BrandMark';
import { getUserInitials, type UserAccount } from './types';

interface PilihModePageProps {
  user: UserAccount;
  onSelectMode: (mode: SessionMode) => void;
}

export function PilihModePage({ user, onSelectMode }: PilihModePageProps) {
  const initials = getUserInitials(user.nama);

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12 max-w-5xl mx-auto bg-ivory text-light-on-surface">
      {/* Top Header */}
      <header className="flex items-center justify-between gap-4 animate-entrance">
        <div className="inline-flex items-center gap-2.5">
          <RuangBarengLogoSvg className="w-10 h-8 shrink-0" />
          <div className="flex flex-col">
            <span className="font-headline text-headline-sm leading-none">
              <span className="text-navy">Ruang</span>
              <span className="text-strawberry">Bareng</span>
            </span>
            <span className="inline-flex items-center gap-1 font-label text-label-md text-light-on-surface-variant">
              <MakaraBadge className="w-3.5 h-3.5 object-contain shrink-0" />
              <span>Fasilkom UI</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 px-3 py-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant">
          <div className="w-8 h-8 rounded-full bg-dandelion text-on-dandelion border-2 border-dandelion font-headline font-bold text-xs flex items-center justify-center shrink-0">
            {initials}
          </div>
          <span className="hidden sm:inline font-label text-label-md text-light-on-surface">
            {user.nama} · {user.email}
          </span>
        </div>
      </header>

      {/* Main Mode Selection */}
      <main className="my-10 flex flex-col gap-8">
        <div className="flex flex-col gap-2 max-w-xl animate-entrance">
          <span className="inline-flex w-fit px-3 py-1 rounded-md bg-dandelion text-on-dandelion font-label text-label-md">
            Pilih Suasana Pertemuan
          </span>
          <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-navy text-balance">
            Mau belajar bareng secara Online atau Offline?
          </h1>
          <p className="font-body text-body-lg text-light-on-surface-variant">
            Di kedua mode ini kamu bisa membuat sesi sendiri maupun bergabung ke sesi teman Fasilkom lain.
          </p>
        </div>

        {/* Two Mode Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch animate-entrance anim-delay-1">
          {/* Card Online */}
          <article className="bg-light-surface-container-lowest border-2 border-light-outline-variant rounded-lg p-6 sm:p-8 flex flex-col justify-between gap-6 hover:border-light-primary transition-colors duration-state-change ease-state-change h-full">
            <div className="flex flex-col gap-4">
              <div className="w-14 h-14 rounded-lg bg-light-primary-container text-light-on-primary-container inline-flex items-center justify-center">
                <Video className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-2">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Online
                </h2>
                <p className="font-body text-body-lg text-light-on-surface-variant">
                  Belajar bersama secara virtual lewat Google Meet atau Zoom. Praktis saat di kos atau sebelum kelas dimulai.
                </p>
              </div>
              <ul className="flex flex-col gap-2 pt-2">
                <li className="flex items-center gap-2 font-body text-body-md text-light-on-surface-variant">
                  <CheckCircle2 className="w-4 h-4 text-light-primary shrink-0" aria-hidden="true" />
                  <span>Tautan Google Meet atau Zoom langsung tersedia</span>
                </li>
                <li className="flex items-center gap-2 font-body text-body-md text-light-on-surface-variant">
                  <CheckCircle2 className="w-4 h-4 text-light-primary shrink-0" aria-hidden="true" />
                  <span>Bisa pilih suasana pakai lagu, di-mute, atau diskusi</span>
                </li>
              </ul>
            </div>

            <footer className="pt-4 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => onSelectMode('online')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change ease-state-change cursor-pointer whitespace-nowrap"
              >
                <span>Pilih Mode Online</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </footer>
          </article>

          {/* Card Offline */}
          <article className="bg-light-surface-container-lowest border-2 border-light-outline-variant rounded-lg p-6 sm:p-8 flex flex-col justify-between gap-6 hover:border-light-secondary transition-colors duration-state-change ease-state-change h-full">
            <div className="flex flex-col gap-4">
              <div className="w-14 h-14 rounded-lg bg-light-secondary-container text-light-on-secondary-container inline-flex items-center justify-center">
                <Building2 className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-2">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Offline
                </h2>
                <p className="font-body text-body-lg text-light-on-surface-variant">
                  Ketemu langsung di area Fasilkom UI atau lokasi lain di sekitar kampus biar diskusi makin seru.
                </p>
              </div>
              <ul className="flex flex-col gap-2 pt-2">
                <li className="flex items-center gap-2 font-body text-body-md text-light-on-surface-variant">
                  <CheckCircle2 className="w-4 h-4 text-light-secondary shrink-0" aria-hidden="true" />
                  <span>Pilihan Fasilkom UI, Perpustakaan UI, Kylau &amp; Pndar</span>
                </li>
                <li className="flex items-center gap-2 font-body text-body-md text-light-on-surface-variant">
                  <CheckCircle2 className="w-4 h-4 text-light-secondary shrink-0" aria-hidden="true" />
                  <span>Bisa sematkan tautan Google Maps lokasi lain</span>
                </li>
              </ul>
            </div>

            <footer className="pt-4 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => onSelectMode('offline')}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-md bg-light-secondary text-light-on-secondary font-label text-label-lg hover:opacity-90 transition-opacity duration-state-change ease-state-change cursor-pointer whitespace-nowrap"
              >
                <span>Pilih Mode Offline</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </footer>
          </article>
        </div>
      </main>

      {/* Footer */}
      <footer className="pt-4 border-t border-light-outline-variant flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 font-body text-body-md text-light-on-surface-variant">
          <MakaraBadge className="w-4 h-4 object-contain shrink-0" />
          <span>RuangBareng Fasilkom UI · Nggak harus jago buat belajar bareng</span>
        </div>
        <span className="font-label text-label-md text-light-primary">
          {user.nama} · {JURUSAN_MAP[user.prodi]} {user.angkatan}
        </span>
      </footer>
    </div>
  );
}
