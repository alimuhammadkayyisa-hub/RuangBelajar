import React from 'react';
import {
  Building2,
  CheckCircle2,
  MessageSquare,
  Music,
  Search,
  Video,
  VolumeX,
} from 'lucide-react';
import type { CourseItem, JurusanCode } from '../data/courses';
import {
  sanitizeOnlineMeetingUrl,
  type AcademicTag,
  type SessionMode,
  type SessionVibe,
} from '../utils/studyLogic';
import { OfflineLocationPicker } from './OfflineLocationPicker';

const ACADEMIC_TAGS: AcademicTag[] = [
  'Persiapan Quiz',
  'Praktikum',
  'TP',
  'UTS/UAS',
  'Review Materi',
];

interface BuatSesiPageProps {
  formMode: SessionMode;
  onChangeMode: (mode: SessionMode) => void;
  formJurusanFilter: 'ALL' | JurusanCode;
  onChangeJurusanFilter: (jur: 'ALL' | JurusanCode) => void;
  formCourseSearch: string;
  onChangeCourseSearch: (q: string) => void;
  filteredCourses: CourseItem[];
  formSelectedCourseKode: string;
  onSelectCourseKode: (kode: string) => void;
  formTanggal: string;
  onChangeTanggal: (val: string) => void;
  formJamMulai: string;
  onChangeJamMulai: (val: string) => void;
  formKapasitas: number;
  onChangeKapasitas: (val: number) => void;
  formDurasi: number;
  onChangeDurasi: (val: number) => void;
  formTagAkademik: AcademicTag;
  onChangeTagAkademik: (tag: AcademicTag) => void;
  formDeskripsi: string;
  onChangeDeskripsi: (val: string) => void;
  formVibes: SessionVibe;
  onChangeVibes: (vibe: SessionVibe) => void;
  formLokasiGedung: string;
  formLokasiLat: number;
  formLokasiLng: number;
  formLokasiMapsUrl: string;
  onChangeOfflineLocation: (next: {
    lokasi: string;
    lat: number;
    lng: number;
    mapsUrl: string;
  }) => void;
  formMeetUrl: string;
  onChangeMeetUrl: (val: string) => void;
  formError: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onCancel?: () => void;
}

export function BuatSesiPage({
  formMode,
  onChangeMode,
  formJurusanFilter,
  onChangeJurusanFilter,
  formCourseSearch,
  onChangeCourseSearch,
  filteredCourses,
  formSelectedCourseKode,
  onSelectCourseKode,
  formTanggal,
  onChangeTanggal,
  formJamMulai,
  onChangeJamMulai,
  formKapasitas,
  onChangeKapasitas,
  formDurasi,
  onChangeDurasi,
  formTagAkademik,
  onChangeTagAkademik,
  formDeskripsi,
  onChangeDeskripsi,
  formVibes,
  onChangeVibes,
  formLokasiGedung,
  formLokasiLat,
  formLokasiLng,
  formLokasiMapsUrl,
  onChangeOfflineLocation,
  formMeetUrl,
  onChangeMeetUrl,
  formError,
  onSubmit,
  onCancel,
}: BuatSesiPageProps) {
  const selectedCourse =
    filteredCourses.find((c) => c.kode === formSelectedCourseKode) ||
    filteredCourses[0];

  const handleCourseSearchInput = (value: string) => {
    onChangeCourseSearch(value);
    const exactMatch = filteredCourses.find(
      (c) =>
        c.nama.toLowerCase() === value.trim().toLowerCase() ||
        `${c.kode} — ${c.nama}`.toLowerCase() === value.trim().toLowerCase()
    );
    if (exactMatch) {
      onSelectCourseKode(exactMatch.kode);
    }
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col gap-6">
      {/* Pale Shell Banner Header */}
      <header className="relative overflow-hidden bg-pale-shell/60 border-2 border-navy/20 rounded-xl p-5 sm:p-6 flex flex-col gap-1.5 animate-entrance">
        <h1 className="font-headline text-headline-lg text-navy relative z-10">
          Buat Sesi Belajar
        </h1>
        <p className="font-body text-body-lg text-light-on-primary-container relative z-10">
          Atur jadwal, topik, dan suasana belajar yang kamu inginkan agar teman Fasilkom lain bisa bergabung.
        </p>
      </header>

      <form
        onSubmit={onSubmit}
        className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 sm:p-8 flex flex-col gap-6 animate-entrance delay-1"
      >
        {formError && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-light-error-container border border-light-error/30 text-light-on-error-container font-body text-body-md"
          >
            {formError}
          </div>
        )}

        {/* Mode Belajar Selector */}
        <div className="flex flex-col gap-2">
          <span className="font-label text-label-lg text-light-on-surface">
            Mode Belajar
          </span>
          <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Mode belajar">
            <button
              type="button"
              onClick={() => onChangeMode('offline')}
              className={`flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 rounded-md font-label text-label-lg transition duration-state-change cursor-pointer ${
                formMode === 'offline'
                  ? 'border-2 border-strawberry bg-soft-pink/60 text-navy'
                  : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:border-strawberry'
              }`}
            >
              <Building2 className="w-5 h-5 shrink-0 text-strawberry" aria-hidden="true" />
              <span>Offline (Tatap Muka)</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('online')}
              className={`flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 rounded-md font-label text-label-lg transition duration-state-change cursor-pointer ${
                formMode === 'online'
                  ? 'border-2 border-navy bg-pale-shell/60 text-navy'
                  : 'border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant hover:border-navy'
              }`}
            >
              <Video className="w-5 h-5 shrink-0 text-navy" aria-hidden="true" />
              <span>Online (Virtual)</span>
            </button>
          </div>
        </div>

        {/* Mata Kuliah Searchable Catalog + Jurusan Filter */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="buat-matkul-search"
              className="font-label text-label-lg text-light-on-surface"
            >
              Mata Kuliah (SI · IK · KA)
            </label>
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter jurusan mata kuliah"
            >
              {(
                [
                  { id: 'ALL', label: 'Semua' },
                  { id: 'SI', label: 'Sistem Informasi' },
                  { id: 'IK', label: 'Ilmu Komputer' },
                  { id: 'AI', label: 'Kecerdasan Buatan' },
                ] as const
              ).map((jur) => (
                <button
                  key={jur.id}
                  type="button"
                  onClick={() => onChangeJurusanFilter(jur.id)}
                  className={`px-3 py-1 rounded-full font-label text-label-md transition duration-state-change cursor-pointer whitespace-nowrap ${
                    formJurusanFilter === jur.id
                      ? 'bg-navy text-ivory'
                      : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-navy'
                  }`}
                >
                  {jur.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative flex items-center">
            <Search
              className="w-5 h-5 absolute left-3.5 text-navy pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="buat-matkul-search"
              type="text"
              value={formCourseSearch}
              onChange={(e) => handleCourseSearchInput(e.target.value)}
              placeholder="Ketik nama atau kode mata kuliah SI, Ilkom, atau AI..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
            />
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-light-on-surface-variant">
              Pilih Mata Kuliah ({filteredCourses.length} tersedia)
            </span>
            <select
              value={formSelectedCourseKode}
              onChange={(e) => onSelectCourseKode(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
            >
              {filteredCourses.map((c) => (
                <option key={`${c.jurusan}-${c.kode}`} value={c.kode}>
                  [{c.jurusan}] {c.kode} — {c.nama}
                </option>
              ))}
            </select>
            {selectedCourse && (
              <span className="font-mono text-mono-md text-navy">
                Terpilih: {selectedCourse.kode} · {selectedCourse.nama} ({selectedCourse.sks} SKS)
              </span>
            )}
          </label>
        </div>

        {/* Tanggal & Jam Mulai */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-light-on-surface">
              Tanggal Mulai
            </span>
            <input
              type="date"
              value={formTanggal}
              onChange={(e) => onChangeTanggal(e.target.value)}
              required
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-label-lg text-light-on-surface">
              Jam Mulai (WIB)
            </span>
            <input
              type="time"
              value={formJamMulai}
              onChange={(e) => onChangeJamMulai(e.target.value)}
              required
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
            />
          </label>
        </div>

        {/* Kapasitas & Durasi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">
                Kapasitas Maksimal Teman Belajar
              </span>
              <input
                type="number"
                min={2}
                max={20}
                value={formKapasitas}
                onChange={(e) => onChangeKapasitas(Number(e.target.value) || 2)}
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md tabular-nums focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
              />
            </label>
            <span className="font-body text-xs text-light-on-surface-variant">
              Kamu otomatis terhitung sebagai teman belajar pertama.
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">
                Durasi Belajar (menit)
              </span>
              <input
                type="number"
                min={30}
                step={15}
                value={formDurasi}
                onChange={(e) => onChangeDurasi(Number(e.target.value) || 30)}
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md tabular-nums focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
              />
            </label>
            <span className="font-body text-xs text-light-on-surface-variant">
              Minimal 30 menit per sesi belajar.
            </span>
          </div>
        </div>

        {/* Tag Akademik */}
        <div className="flex flex-col gap-2">
          <span className="font-label text-label-lg text-light-on-surface">
            Tag Fokus Akademik
          </span>
          <div className="flex flex-wrap gap-2">
            {ACADEMIC_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onChangeTagAkademik(tag)}
                className={`px-3.5 py-1.5 rounded-full font-label text-label-md transition duration-state-change cursor-pointer whitespace-nowrap ${
                  formTagAkademik === tag
                    ? 'bg-dandelion text-on-dandelion font-semibold'
                    : 'bg-light-surface-container-low text-light-on-surface-variant hover:text-navy'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {/* Deskripsi Topik */}
        <label className="flex flex-col gap-1.5">
          <span className="font-label text-label-lg text-light-on-surface">
            Deskripsi atau Fokus Topik Pembelajaran
          </span>
          <textarea
            rows={3}
            value={formDeskripsi}
            onChange={(e) => onChangeDeskripsi(e.target.value)}
            placeholder="Contoh: Review AVL Tree, Graph Traversal, dan latihan soal UAS tahun lalu."
            className="w-full px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
          />
        </label>

        {/* Vibes Belajar (3 Selectable Cards) */}
        <div className="flex flex-col gap-2.5">
          <span className="font-label text-label-lg text-light-on-surface">
            Vibes Belajar
          </span>
          <div className="grid grid-cols-1 gap-3 items-stretch" role="radiogroup" aria-label="Pilih vibes belajar">
            <button
              type="button"
              onClick={() => onChangeVibes('lagu')}
              className={`w-full text-left p-4 rounded-lg flex items-center gap-4 transition duration-state-change cursor-pointer ${
                formVibes === 'lagu'
                  ? 'border-2 border-navy bg-pale-shell/35'
                  : 'border border-light-outline-variant bg-light-surface-container-lowest hover:border-navy'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
                  formVibes === 'lagu'
                    ? 'bg-navy text-ivory'
                    : 'bg-light-surface-container text-navy'
                }`}
              >
                <Music className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md text-navy">
                  Pakai lagu.
                </span>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  Belajar santai ditemani musik latar.
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onChangeVibes('mute')}
              className={`w-full text-left p-4 rounded-lg flex items-center gap-4 transition duration-state-change cursor-pointer ${
                formVibes === 'mute'
                  ? 'border-2 border-navy bg-pale-shell/35'
                  : 'border border-light-outline-variant bg-light-surface-container-lowest hover:border-navy'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
                  formVibes === 'mute'
                    ? 'bg-navy text-ivory'
                    : 'bg-soft-pink text-strawberry'
                }`}
              >
                <VolumeX className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md text-navy">
                  Tenang, semua di-mute.
                </span>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  Fokus penuh dalam suasana hening.
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onChangeVibes('diskusi')}
              className={`w-full text-left p-4 rounded-lg flex items-center gap-4 transition duration-state-change cursor-pointer ${
                formVibes === 'diskusi'
                  ? 'border-2 border-navy bg-pale-shell/35'
                  : 'border border-light-outline-variant bg-light-surface-container-lowest hover:border-navy'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${
                  formVibes === 'diskusi'
                    ? 'bg-navy text-ivory'
                    : 'bg-light-surface-container text-navy'
                }`}
              >
                <MessageSquare className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md text-navy">
                  Diskusi, boleh tanya dan ngobrol.
                </span>
                <span className="font-body text-body-md text-light-on-surface-variant">
                  Aktif bertukar pikiran dan saling bantu soal.
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Conditional Location Fields */}
        {formMode === 'offline' ? (
          <div className="p-4 sm:p-5 rounded-xl bg-light-surface-container-low border border-light-outline-variant">
            <OfflineLocationPicker
              value={{
                lokasi: formLokasiGedung,
                lat: formLokasiLat,
                lng: formLokasiLng,
                mapsUrl: formLokasiMapsUrl,
              }}
              onChange={onChangeOfflineLocation}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-2 p-4 sm:p-5 rounded-xl bg-pale-shell/25 border border-navy/20">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">
                Link Google Meet atau Zoom (Mode Online)
              </span>
              <input
                type="url"
                value={formMeetUrl}
                onChange={(e) => onChangeMeetUrl(e.target.value)}
                placeholder="https://meet.google.com/xxx-xxxx-xxx"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:outline-hidden focus:border-navy focus:ring-1 focus:ring-navy"
              />
              <span className="font-body text-xs text-light-on-surface-variant">
                {formMeetUrl.trim() ? (
                  <>
                    Tautan tervalidasi (HTTP/HTTPS):{' '}
                    <code className="font-mono text-navy">
                      {sanitizeOnlineMeetingUrl(formMeetUrl)}
                    </code>
                  </>
                ) : (
                  'Masukkan tautan Google Meet, Zoom, atau Discord ruang belajarmu.'
                )}
              </span>
            </label>
          </div>
        )}

        {/* Submit / Cancel Buttons */}
        <div className="pt-4 border-t border-light-outline-variant flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center justify-center px-5 py-2.5 min-h-[48px] rounded-md border border-light-outline-variant text-light-on-surface font-label text-label-lg hover:bg-light-surface-container transition-colors duration-state-change cursor-pointer"
            >
              <span>Batal</span>
            </button>
          )}
          <button
            type="submit"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[48px] rounded-md bg-navy text-ivory font-label text-label-lg hover:opacity-90 active:scale-[0.98] transition duration-state-change cursor-pointer whitespace-nowrap"
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Buat Sesi</span>
          </button>
        </div>
      </form>
    </div>
  );
}
