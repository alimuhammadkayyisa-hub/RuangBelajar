export type JurusanCode = 'SI' | 'IK' | 'AI';

export interface CourseItem {
  id: string;
  kode: string;
  nama: string;
  jurusan: JurusanCode;
  jurusanLabel: string;
  sks: number;
  kategori: 'Wajib Fakultas' | 'Wajib Prodi' | 'Pilihan';
}

export const JURUSAN_MAP: Record<JurusanCode, string> = {
  SI: 'Sistem Informasi',
  IK: 'Ilmu Komputer',
  AI: 'Kecerdasan Buatan',
};

export const FASILKOM_COURSES: CourseItem[] = [
  // =========================================================================
  // SISTEM INFORMASI (SI) - Wajib & Pilihan
  // =========================================================================
  { id: 'si-01', kode: 'CSGE601020', nama: 'Dasar-Dasar Pemrograman 1', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'si-02', kode: 'CSGE601021', nama: 'Dasar-Dasar Pemrograman 2', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'si-03', kode: 'CSGE601010', nama: 'Matematika Diskret 1', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'si-04', kode: 'CSGE601011', nama: 'Matematika Diskret 2', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'si-05', kode: 'CSGE601012', nama: 'Kalkulus 1', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'si-06', kode: 'CSGE601015', nama: 'Aljabar Linier', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'si-07', kode: 'CSIE601030', nama: 'Prinsip-Prinsip Sistem Informasi', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'si-08', kode: 'CSGE602040', nama: 'Struktur Data & Algoritma', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'si-09', kode: 'CSGE602022', nama: 'Pemrograman Berbasis Platform', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'si-10', kode: 'CSGE602070', nama: 'Basis Data', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'si-11', kode: 'CSIE602050', nama: 'Analisis & Perancangan Sistem Informasi', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'si-12', kode: 'CSIE602060', nama: 'Manajemen Proyek TI', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'si-13', kode: 'CSGE602013', nama: 'Statistika & Probabilitas', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'si-14', kode: 'CSIE602080', nama: 'Administrasi Bisnis', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'si-15', kode: 'CSIE603051', nama: 'Rekayasa Perangkat Lunak', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'si-16', kode: 'CSIE603071', nama: 'Arsitektur & Pemrograman Aplikasi Perusahaan', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'si-17', kode: 'CSIE603081', nama: 'Tata Kelola TI', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'si-18', kode: 'CSGE602090', nama: 'Sistem Interaksi', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'si-19', kode: 'CSIE603090', nama: 'Keamanan Informasi', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'si-20', kode: 'CSIE603032', nama: 'E-Business & E-Commerce', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'si-21', kode: 'CSIE604072', nama: 'Business Intelligence & Data Warehousing', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Pilihan' },
  { id: 'si-22', kode: 'CSIE604082', nama: 'Enterprise Resource Planning (ERP)', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Pilihan' },
  { id: 'si-23', kode: 'CSIE604085', nama: 'Audit Sistem Informasi', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Pilihan' },
  { id: 'si-24', kode: 'CSIE604091', nama: 'UI/UX Design & Research', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Pilihan' },
  { id: 'si-25', kode: 'CSIE604095', nama: 'Manajemen Layanan TI (ITSM)', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Pilihan' },
  { id: 'si-26', kode: 'CSIE604098', nama: 'Knowledge Management', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Pilihan' },
  { id: 'si-27', kode: 'CSIE604099', nama: 'Digital Marketing & Analytics', jurusan: 'SI', jurusanLabel: 'Sistem Informasi', sks: 3, kategori: 'Pilihan' },

  // =========================================================================
  // ILMU KOMPUTER (IK) - Wajib & Pilihan
  // =========================================================================
  { id: 'ik-01', kode: 'CSGE601020', nama: 'Dasar-Dasar Pemrograman 1', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'ik-02', kode: 'CSGE601021', nama: 'Dasar-Dasar Pemrograman 2', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'ik-03', kode: 'CSGE601010', nama: 'Matematika Diskret 1', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'ik-04', kode: 'CSGE601011', nama: 'Matematika Diskret 2', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'ik-05', kode: 'CSGE601012', nama: 'Kalkulus 1', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'ik-06', kode: 'CSCM601013', nama: 'Kalkulus 2', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'ik-07', kode: 'CSGE601015', nama: 'Aljabar Linier', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'ik-08', kode: 'CSCM601150', nama: 'Pengantar Organisasi Komputer', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'ik-09', kode: 'CSGE602040', nama: 'Struktur Data & Algoritma', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'ik-10', kode: 'CSCM602041', nama: 'Desain & Analisis Algoritma', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'ik-11', kode: 'CSGE602055', nama: 'Sistem Operasi', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'ik-12', kode: 'CSCM602065', nama: 'Jaringan Komputer', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'ik-13', kode: 'CSGE602070', nama: 'Basis Data', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'ik-14', kode: 'CSCM603125', nama: 'Pemrograman Lanjut', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'ik-15', kode: 'CSCM603018', nama: 'Teori Bahasa & Automata', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'ik-16', kode: 'CSGE602013', nama: 'Statistika & Probabilitas', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'ik-17', kode: 'CSCM603019', nama: 'Analisis Numerik', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'ik-18', kode: 'CSCM603052', nama: 'Rekayasa Perangkat Lunak', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'ik-19', kode: 'CSCM604160', nama: 'Kriptografi & Keamanan Informasi', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Pilihan' },
  { id: 'ik-20', kode: 'CSCM604155', nama: 'Pemrograman Sistem & Konkurensi', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Pilihan' },
  { id: 'ik-21', kode: 'CSCM604170', nama: 'Komputasi Awan & Terdistribusi', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Pilihan' },
  { id: 'ik-22', kode: 'CSCM604180', nama: 'Grafika Komputer', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Pilihan' },
  { id: 'ik-23', kode: 'CSCM604142', nama: 'Teknik Kompilasi', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Pilihan' },
  { id: 'ik-24', kode: 'CSCM604190', nama: 'Pengembangan Game', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Pilihan' },
  { id: 'ik-25', kode: 'CSCM604168', nama: 'Keamanan Jaringan & Pentesting', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Pilihan' },
  { id: 'ik-26', kode: 'CSCM604175', nama: 'Internet of Things (IoT)', jurusan: 'IK', jurusanLabel: 'Ilmu Komputer', sks: 3, kategori: 'Pilihan' },

  // =========================================================================
  // KECERDASAN BUATAN (AI) - Wajib & Pilihan
  // =========================================================================
  { id: 'ai-01', kode: 'CSGE601020', nama: 'Dasar-Dasar Pemrograman 1', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'ai-02', kode: 'CSGE601021', nama: 'Dasar-Dasar Pemrograman 2', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'ai-03', kode: 'CSGE601012', nama: 'Kalkulus 1', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'ai-04', kode: 'CSAI601013', nama: 'Kalkulus 2', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'ai-05', kode: 'CSGE601015', nama: 'Aljabar Linier', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'ai-06', kode: 'CSGE601010', nama: 'Matematika Diskret 1', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'ai-07', kode: 'CSGE602013', nama: 'Statistika & Probabilitas', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Wajib Fakultas' },
  { id: 'ai-08', kode: 'CSGE602040', nama: 'Struktur Data & Algoritma', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 4, kategori: 'Wajib Fakultas' },
  { id: 'ai-09', kode: 'CSAI602200', nama: 'Pengantar Kecerdasan Buatan & Sains Data', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'ai-10', kode: 'CSAI603210', nama: 'Pembelajaran Mesin (Machine Learning)', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'ai-11', kode: 'CSAI603220', nama: 'Pembelajaran Mendalam (Deep Learning)', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'ai-12', kode: 'CSAI603230', nama: 'Pemrosesan Bahasa Alami (NLP)', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'ai-13', kode: 'CSAI603240', nama: 'Visi Komputer (Computer Vision)', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 4, kategori: 'Wajib Prodi' },
  { id: 'ai-14', kode: 'CSAI603250', nama: 'Representasi Pengetahuan & Penalaran', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'ai-15', kode: 'CSAI602018', nama: 'Optimisasi untuk AI', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Wajib Prodi' },
  { id: 'ai-16', kode: 'CSAI603290', nama: 'Etika & Tata Kelola AI', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 2, kategori: 'Wajib Prodi' },
  { id: 'ai-17', kode: 'CSAI604260', nama: 'Pembelajaran Penguatan (Reinforcement Learning)', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Pilihan' },
  { id: 'ai-18', kode: 'CSAI604270', nama: 'Generative AI & Large Language Models', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Pilihan' },
  { id: 'ai-19', kode: 'CSAI604280', nama: 'Robotika & Sistem Otonom', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Pilihan' },
  { id: 'ai-20', kode: 'CSAI604235', nama: 'Information Retrieval & Search Engines', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Pilihan' },
  { id: 'ai-21', kode: 'CSAI604245', nama: 'Pemrosesan Suara & Audio', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Pilihan' },
  { id: 'ai-22', kode: 'CSAI604255', nama: 'Bioinformatika & AI Kesehatan', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Pilihan' },
  { id: 'ai-23', kode: 'CSAI604295', nama: 'MLOps & Deployment Sistem AI', jurusan: 'AI', jurusanLabel: 'Kecerdasan Buatan', sks: 3, kategori: 'Pilihan' },
];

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
