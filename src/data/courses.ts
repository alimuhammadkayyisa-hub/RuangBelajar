import {
  ALL_CURRICULUM_2024_COURSES,
  type CurriculumCourseEntity,
} from './curriculum2024.ts';

export type JurusanCode = 'SI' | 'IK' | 'AI';

export interface CourseItem {
  id: string;
  kode: string;
  nama: string;
  jurusan: JurusanCode;
  jurusanLabel: string;
  sks: number;
  kategori: 'Wajib Universitas' | 'Wajib Fakultas' | 'Wajib Prodi' | 'Wajib Rumpun KA' | 'Pilihan';
  groupCode?: string;
  groupLabel?: string;
  laboratories?: string[];
  semester?: number | null;
}

export const JURUSAN_MAP: Record<JurusanCode, string> = {
  SI: 'Sistem Informasi',
  IK: 'Ilmu Komputer',
  AI: 'Kecerdasan Artifisial',
};

function mapCurriculumEntityToCourseItem(entity: CurriculumCourseEntity): CourseItem {
  const jurusan: JurusanCode = entity.program_id === 'KA' ? 'AI' : entity.program_id;
  let kategori: CourseItem['kategori'] = 'Pilihan';
  if (entity.course_status === 'Wajib') {
    if (entity.course_group === 'MKWU') kategori = 'Wajib Universitas';
    else if (entity.course_group === 'MKWF') kategori = 'Wajib Fakultas';
    else if (entity.course_group === 'MKWPS') kategori = 'Wajib Prodi';
    else kategori = 'Wajib Rumpun KA';
  }

  const canonicalCode =
    entity.course_code ||
    (entity.course_name === 'Struktur Data & Algoritma'
      ? 'CSGE602040'
      : entity.course_name === 'Basis Data'
      ? 'CSGE602070'
      : entity.course_name === 'Dasar-Dasar Pemrograman 1'
      ? 'CSGE601020'
      : entity.course_name === 'Dasar-Dasar Pemrograman 2'
      ? 'CSGE601021'
      : `${entity.program_id}-${entity.course_id.toUpperCase()}`);

  return {
    id: entity.course_id,
    kode: canonicalCode,
    nama: entity.course_name,
    jurusan,
    jurusanLabel: entity.program_name,
    sks: entity.credits ?? 3,
    kategori,
    groupCode: entity.course_group,
    groupLabel: entity.course_group_label,
    laboratories: entity.laboratories,
    semester: entity.semester,
  };
}

export const FASILKOM_COURSES: CourseItem[] = ALL_CURRICULUM_2024_COURSES.map(
  mapCurriculumEntityToCourseItem
);

export interface CampusSpotLocation {
  id: string;
  nama: string;
  gedung: string;
  deskripsi: string;
  lat: number;
  lng: number;
  kapasitasMeja: number;
  fasilitas: string[];
}

export const FASILKOM_CAMPUS_SPOTS: CampusSpotLocation[] = [
  {
    id: 'gedung-baru-fasilkom',
    nama: 'Gedung Baru Fasilkom UI',
    gedung: 'Fasilkom UI Depok',
    deskripsi: 'Area meja kolaborasi dekat jembatan penghubung & ruang kaca mahasiswa.',
    lat: -6.370312,
    lng: 106.827062,
    kapasitasMeja: 8,
    fasilitas: ['Stopkontak Lengkap', 'AC Dingin', 'Wi-Fi UI-Connect'],
  },
  {
    id: 'gedung-lama-fasilkom',
    nama: 'Gedung Lama Fasilkom UI',
    gedung: 'Fasilkom UI Depok',
    deskripsi: 'Area diskusi dekat koridor kelas, perpustakaan fakultas, dan meja belajar.',
    lat: -6.364964,
    lng: 106.828658,
    kapasitasMeja: 6,
    fasilitas: ['Zona Fokus', 'Dekat Kelas & Lab', 'Stopkontak Meja'],
  },
  {
    id: 'perpustakaan-ui',
    nama: 'Perpustakaan UI',
    gedung: 'Crystal of Knowledge UI Depok',
    deskripsi: 'Perpustakaan pusat Universitas Indonesia dengan ruang baca luas menghadap danau.',
    lat: -6.365156,
    lng: 106.831671,
    kapasitasMeja: 12,
    fasilitas: ['Ruang Diskusi', 'Koleksi Lengkap', 'Pemandangan Danau'],
  },
  {
    id: 'kylau-common-space',
    nama: 'Kylau Common Space',
    gedung: 'Area Sekitar Kampus UI',
    deskripsi: 'Co-working & kafe belajar favorit mahasiswa untuk nugas kelompok dan review TP.',
    lat: -6.369812,
    lng: 106.833418,
    kapasitasMeja: 8,
    fasilitas: ['Boleh Diskusi Aktif', 'Kopi & Makanan', 'Wi-Fi Cepat'],
  },
  {
    id: 'pndar-all-day',
    nama: 'Pndar All Day',
    gedung: 'Area Sekitar Kampus UI',
    deskripsi: 'Spot belajar nyaman sepanjang hari untuk sesi fokus maupun kerja kelompok.',
    lat: -6.371245,
    lng: 106.832194,
    kapasitasMeja: 8,
    fasilitas: ['Meja Lebar', 'Stopkontak Setiap Meja', 'Suasana Produktif'],
  },
];
