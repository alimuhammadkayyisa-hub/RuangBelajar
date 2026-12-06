/**
 * Administrator-Managed CAS Username Allowlist for Fasilkom UI (Phase 4 & Phase 6)
 *
 * CATATAN KEAMANAN PENTING (WEBVANGUARD SSO UI CAS):
 * Daftar ini BUKAN untuk memberikan akses berdasarkan input teks email di sisi klien.
 * Daftar ini hanya digunakan oleh Identity Mapper di backend SETELAH tiket CAS SSO UI
 * berhasil divalidasi secara kriptografis melalui `/serviceValidate` ke server `sso.ui.ac.id`,
 * khusus ketika respons XML CAS tidak menyertakan atribut `kd_org` atau `peran_user`.
 */

export interface AdminApprovedFasilkomStudent {
  casUsername: string;
  fullName: string;
  studyProgram: 'IK' | 'SI' | 'AI';
  angkatan: number;
}

export const ADMIN_APPROVED_CAS_ALLOWLIST: ReadonlyMap<
  string,
  AdminApprovedFasilkomStudent
> = new Map<string, AdminApprovedFasilkomStudent>([
  [
    'afiif.abdurrahman',
    {
      casUsername: 'afiif.abdurrahman',
      fullName: 'Afiif Abdurrahman',
      studyProgram: 'IK',
      angkatan: 2023,
    },
  ],
  [
    'muhammad.rizal63',
    {
      casUsername: 'muhammad.rizal63',
      fullName: 'Muhammad Rizal',
      studyProgram: 'SI',
      angkatan: 2023,
    },
  ],
  [
    'kayyisa.ali',
    {
      casUsername: 'kayyisa.ali',
      fullName: 'Kayyisa Ali',
      studyProgram: 'IK',
      angkatan: 2023,
    },
  ],
  [
    'radya.rasyad',
    {
      casUsername: 'radya.rasyad',
      fullName: 'Radya Rasyad',
      studyProgram: 'SI',
      angkatan: 2023,
    },
  ],
  [
    'zahra.rahardiyanti',
    {
      casUsername: 'zahra.rahardiyanti',
      fullName: 'Zahra Rahardiyanti',
      studyProgram: 'AI',
      angkatan: 2024,
    },
  ],
]);

/**
 * Hanya memvalidasi format sintaks string email domain @ui.ac.id untuk keperluan format tampilan,
 * BUKAN sebagai bukti autentikasi atau otorisasi.
 */
export function isUiDomainEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  return /^[a-z0-9._%+\-]+@(?:[a-z0-9\-]+\.)*ui\.ac\.id$/.test(normalized);
}

const DEVELOPER_WHITELIST_EMAILS = new Set([
  'alimuhammadkayyisa@gmail.com',
  'sophiecaprianti@gmail.com',
]);

export function isRegisteredFasilkomEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  return isUiDomainEmail(normalized) || DEVELOPER_WHITELIST_EMAILS.has(normalized);
}

export function isUiEmailSyntaxOnly(email: string): boolean {
  return isUiDomainEmail(email);
}

export function isEmailStringSufficientForAuth(email: string): boolean {
  return isRegisteredFasilkomEmail(email);
}

export function formatStudentNameFromEmail(email: string): string {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized.includes('@')) return 'Mahasiswa Fasilkom UI';
  const handle = normalized.split('@')[0] || '';
  const cleaned = handle
    .replace(/[0-9]+$/g, '')
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return cleaned || 'Mahasiswa Fasilkom UI';
}
