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

  // Known canonical Fasilkom UI course code for Struktur Data & Algoritma when used in session creation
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
    id: 'gedbar',
    nama: 'Gedbar Lt. 2',
    gedung: 'Gedung Baru Fasilkom UI',
    deskripsi: 'Area meja kolaborasi dekat jembatan penghubung & ruang kaca.',
    lat: -6.36462,
    lng: 106.82868,
    kapasitasMeja: 6,
    fasilitas: ['Stopkontak Lengkap', 'AC Dingin', 'Wi-Fi UI-Connect'],
  },
  {
    id: 'gedbarbar',
    nama: 'Gedbarbar',
    gedung: 'Gedung Baru-Baru (Riset & Lab)',
    deskripsi: 'Co-working pod lantai dasar & ruang diskusi kelompok.',
    lat: -6.36421,
    lng: 106.82915,
    kapasitasMeja: 8,
    fasilitas: ['Papan Tulis Kaca', 'Monitor Eksternal', 'Tenang'],
  },
  {
    id: 'gedlam',
    nama: 'Perpus Gedlam',
    gedung: 'Gedung Lama Fasilkom UI',
    deskripsi: 'Area baca hening perpustakaan & bilik fokus individu.',
    lat: -6.36515,
    lng: 106.82852,
    kapasitasMeja: 5,
    fasilitas: ['Zona Hening', 'Koleksi Buku CS', 'Stopkontak Meja'],
  },
  {
    id: 'kantin',
    nama: 'Kantin Fasilkom',
    gedung: 'Area Kantin & Gazebo Balgebun',
    deskripsi: 'Cocok untuk diskusi santai, review TP, dan ngobrol bareng.',
    lat: -6.36538,
    lng: 106.82891,
    kapasitasMeja: 6,
    fasilitas: ['Boleh Ngobrol Keras', 'Dekat Kopi & Makanan', 'Semi-Outdoor'],
  },
];
