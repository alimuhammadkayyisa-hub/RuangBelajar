import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { JurusanCode } from '../data/courses';
import {
  buildSessionIsoTimes,
  type SessionMode,
  type SharedMaterialRecord,
  type StudySessionRecord,
} from '../utils/studyLogic';

// Initialize Firebase SDK with provisioned configuration
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const databaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-dd7133d7-9331-44fb-8034-ba347b908b01';
export const db = getFirestore(app, databaseId);

// In-memory Google OAuth access token cache for Google Workspace Calendar API
let cachedGoogleAccessToken: string | null = null;
let tokenExpiresAtMs = 0;

export function getCachedGoogleAccessToken(): string | null {
  if (cachedGoogleAccessToken && Date.now() < tokenExpiresAtMs) {
    return cachedGoogleAccessToken;
  }
  return null;
}

export async function requestGoogleCalendarToken(): Promise<string> {
  const existing = getCachedGoogleAccessToken();
  if (existing) return existing;
  throw new Error('Menggunakan tautan kalender universal untuk akun terverifikasi.');
}

export interface VerifiedClientSession {
  sessionToken: string;
  csrfToken: string;
  uid: string;
  nama: string;
  email: string | null;
  prodi: JurusanCode;
  angkatan: number;
  mode_terakhir?: SessionMode;
  photoUrl?: string;
  onboarded?: boolean;
  authMethod: 'google_oauth';
  eligible: boolean;
}

let activeMemorySession: VerifiedClientSession | null = null;

export function getActiveMemorySession(): VerifiedClientSession | null {
  return activeMemorySession;
}

export function setActiveMemorySession(session: VerifiedClientSession | null): void {
  activeMemorySession = session;
}

export function buildAuthenticatedHeaders(
  extraHeaders: Record<string, string> = {}
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'RuangBareng-Client',
    ...extraHeaders,
  };
  if (activeMemorySession) {
    headers.Authorization = `Bearer ${activeMemorySession.sessionToken}`;
    headers['X-CSRF-Token'] = activeMemorySession.csrfToken;
  }
  return headers;
}

export interface LocalOnboardedProfile {
  uid: string;
  email: string;
  nama: string;
  prodi: JurusanCode;
  angkatan: number;
  mode_terakhir: SessionMode;
  photoUrl?: string;
  onboarded: boolean;
}

const ONBOARDED_PROFILE_STORAGE_KEY = 'ruangbareng_onboarded_profiles_v1';

export function getLocalOnboardedProfile(
  uid: string,
  email: string
): LocalOnboardedProfile | null {
  try {
    const raw = window.localStorage.getItem(ONBOARDED_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, LocalOnboardedProfile>;
    const keyByEmail = (email || '').trim().toLowerCase();
    return map[uid] || (keyByEmail ? map[keyByEmail] : null) || null;
  } catch {
    return null;
  }
}

export function saveLocalOnboardedProfile(profile: LocalOnboardedProfile): void {
  try {
    const raw = window.localStorage.getItem(ONBOARDED_PROFILE_STORAGE_KEY);
    const map: Record<string, LocalOnboardedProfile> = raw ? JSON.parse(raw) : {};
    if (profile.uid) {
      map[profile.uid] = profile;
    }
    const keyByEmail = (profile.email || '').trim().toLowerCase();
    if (keyByEmail) {
      map[keyByEmail] = profile;
    }
    window.localStorage.setItem(ONBOARDED_PROFILE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Checks whether an active HttpOnly cookie session already exists on the backend.
 */
export async function fetchActiveServerSession(): Promise<VerifiedClientSession | null> {
  try {
    const res = await fetch('/auth/session', {
      method: 'GET',
      headers: {
        'X-Requested-With': 'RuangBareng-Auth',
        ...(activeMemorySession
          ? { Authorization: `Bearer ${activeMemorySession.sessionToken}` }
          : {}),
      },
      credentials: 'include',
    });
    if (!res.ok) {
      setActiveMemorySession(null);
      return null;
    }
    const data = await res.json();
    if (!data?.ok || !data?.session) {
      setActiveMemorySession(null);
      return null;
    }
    const verifiedSession: VerifiedClientSession = {
      sessionToken: data.session.sessionId,
      csrfToken: data.session.csrfToken,
      uid: data.session.uid,
      nama: data.session.fullName,
      email: data.session.email || null,
      prodi: data.session.prodi || 'SI',
      angkatan: data.session.angkatan || 2023,
      mode_terakhir: data.session.mode_terakhir || 'offline',
      photoUrl: data.session.photoUrl,
      onboarded: Boolean(data.session.onboarded),
      authMethod: 'google_oauth',
      eligible: Boolean(data.session.eligible),
    };
    setActiveMemorySession(verifiedSession);
    return verifiedSession;
  } catch {
    return null;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  testFirestoreConnection();
}

/**
 * Translates raw Firebase Auth popup error codes into clear, actionable Indonesian messages.
 */
export function formatFirebaseGoogleAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
    const currentHost =
      typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
    return `Domain aplikasi (${currentHost}) belum terdaftar di Firebase Authentication → Settings → Authorized domains. Tambahkan "${currentHost}" dan "ruangbareng-kolaborasi-belajar-fasilkom-ui.ai.studio" pada Authorized domains di Firebase Console.`;
  }
  if (code === 'auth/popup-blocked' || msg.includes('auth/popup-blocked')) {
    return 'Popup login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu klik tombol Masuk dengan Google kembali.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    msg.includes('auth/popup-closed-by-user')
  ) {
    return 'Jendela login Google ditutup sebelum proses verifikasi selesai. Silakan klik tombol Masuk dengan Google (@ui.ac.id) lagi.';
  }
  if (code === 'auth/operation-not-allowed' || msg.includes('auth/operation-not-allowed')) {
    return 'Sign-in provider Google belum diaktifkan di Firebase Console → Authentication → Sign-in method.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('auth/network-request-failed')) {
    return 'Koneksi jaringan terputus saat menghubungi Google Authentication. Periksa koneksi internetmu lalu coba lagi.';
  }
  return (
    msg ||
    'Gagal masuk dengan akun Google. Pastikan kamu menggunakan akun Google resmi Universitas Indonesia (@ui.ac.id).'
  );
}

/**
 * Primary & Only Authentication Provider: Google OAuth Popup (@ui.ac.id + whitelisted developers).
 * Obtains a real Firebase ID Token JWT (`user.getIdToken()`) and submits it to
 * `/auth/google/verify-token` for server-side verification.
 */
export async function signInWithSecondaryGoogleOAuth(): Promise<VerifiedClientSession> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'select_account',
  });

  let result;
  try {
    result = await signInWithPopup(auth, provider);
  } catch (err: unknown) {
    throw new Error(formatFirebaseGoogleAuthError(err));
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedGoogleAccessToken = credential.accessToken;
    tokenExpiresAtMs = Date.now() + 50 * 60 * 1000;
  }

  const idToken = await result.user.getIdToken(true);

  const response = await fetch('/auth/google/verify-token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'RuangBareng-Auth',
    },
    credentials: 'include',
    body: JSON.stringify({ idToken }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok || !data.session) {
    await firebaseSignOut(auth).catch(() => {});
    throw new Error(
      data.error ||
        'Akses ditolak: Gunakan akun Google resmi Universitas Indonesia (@ui.ac.id).'
    );
  }

  const localProfile = getLocalOnboardedProfile(
    data.session.uid,
    data.session.email || ''
  );

  const verifiedSession: VerifiedClientSession = {
    sessionToken: data.session.sessionId,
    csrfToken: data.session.csrfToken,
    uid: data.session.uid,
    nama: localProfile?.nama || data.session.fullName,
    email: data.session.email || null,
    prodi: localProfile?.prodi || data.session.prodi || 'SI',
    angkatan: localProfile?.angkatan || data.session.angkatan || 2023,
    mode_terakhir: localProfile?.mode_terakhir || data.session.mode_terakhir || 'offline',
    photoUrl: localProfile?.photoUrl || data.session.photoUrl,
    onboarded: Boolean(localProfile?.onboarded || data.session.onboarded),
    authMethod: 'google_oauth',
    eligible: Boolean(data.session.eligible),
  };

  setActiveMemorySession(verifiedSession);
  return verifiedSession;
}

export const signInWithUiGoogle = signInWithSecondaryGoogleOAuth;

/**
 * Update student profile in Firestore
 */
export async function updateUserProfileInFirestore(profile: {
  nama: string;
  prodi: 'SI' | 'IK' | 'AI';
  angkatan: number;
  mode_terakhir: 'online' | 'offline';
  streak_hari: number;
  total_jam_belajar: number;
  helpful_count: number;
}): Promise<void> {
  if (!auth.currentUser) return;
  const userRef = doc(db, 'users', auth.currentUser.uid);
  const safeNama = (profile.nama || 'Mahasiswa Fasilkom UI').trim().slice(0, 100);
  const safeEmail = (
    auth.currentUser.email ||
    auth.currentUser.providerData?.find((p) => p?.email)?.email ||
    ''
  )
    .trim()
    .toLowerCase();

  if (!safeEmail) return;

  try {
    const existingSnap = await getDoc(userRef);
    if (!existingSnap.exists()) {
      await setDoc(userRef, {
        uid: auth.currentUser.uid,
        email: safeEmail,
        nama: safeNama,
        prodi: profile.prodi,
        angkatan: profile.angkatan,
        mode_terakhir: profile.mode_terakhir,
        streak_hari: profile.streak_hari,
        total_jam_belajar: profile.total_jam_belajar,
        helpful_count: profile.helpful_count,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        nama: safeNama,
        prodi: profile.prodi,
        angkatan: profile.angkatan,
        mode_terakhir: profile.mode_terakhir,
        streak_hari: profile.streak_hari,
        total_jam_belajar: profile.total_jam_belajar,
        helpful_count: profile.helpful_count,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
  }
}

/**
 * Persist a newly created study session to Firestore when signed in
 */
export async function saveStudySessionToFirestore(session: StudySessionRecord): Promise<void> {
  if (!auth.currentUser) return;
  const sessionRef = doc(collection(db, 'sessions'), session.id);
  try {
    await setDoc(sessionRef, {
      hostId: auth.currentUser.uid,
      hostNama: session.hostNama,
      courseKode: session.courseKode,
      courseNama: session.courseNama,
      jurusan: session.jurusan,
      mode: session.mode,
      tanggal: session.tanggal,
      jamMulai: session.jamMulai,
      durasiMenit: session.durasiMenit,
      kapasitasMax: session.kapasitasMax,
      pesertaCount: session.pesertaCount,
      deskripsi: session.deskripsi,
      vibes: session.vibes,
      lokasi: session.lokasi,
      tagAkademik: session.tagAkademik,
      isDropIn: session.isDropIn,
      status: session.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `sessions/${session.id}`);
  }
}

/**
 * Persist or delete shared session material metadata in Firestore when signed in
 */
export async function saveSessionMaterialToFirestore(
  material: SharedMaterialRecord
): Promise<void> {
  if (!auth.currentUser || !material.sessionId) return;
  const matRef = doc(db, 'sessions', material.sessionId, 'materials', material.id);
  try {
    await setDoc(matRef, {
      id: material.id,
      sessionId: material.sessionId,
      type: material.type,
      category: material.category,
      title: material.title.slice(0, 140),
      uploaderId: auth.currentUser.uid,
      uploaderName: material.uploaderName.slice(0, 100),
      fileName: material.fileName || null,
      mimeType: material.mimeType || null,
      fileSizeBytes: material.fileSizeBytes || 0,
      externalUrl: material.externalUrl || null,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if subcollection write is skipped
  }
}

export async function deleteSessionMaterialFromFirestore(
  sessionId: string,
  materialId: string
): Promise<void> {
  if (!auth.currentUser || !sessionId || !materialId) return;
  try {
    await deleteDoc(doc(db, 'sessions', sessionId, 'materials', materialId));
  } catch {
    // Non-fatal
  }
}

/**
 * Create an event directly in the user's primary Google Calendar using the OAuth Bearer token
 */
export async function createGoogleCalendarEventDirect(
  session: StudySessionRecord,
  accessToken: string
): Promise<{ htmlLink?: string; id?: string }> {
  const { startIso, endIso } = buildSessionIsoTimes(
    session.tanggal,
    session.jamMulai,
    session.durasiMenit
  );

  const response = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        summary: `[RuangBareng Fasilkom UI] ${session.courseNama} (${session.courseKode})`,
        location: session.lokasi,
        description: `${session.deskripsi}\n\nHost: ${session.hostNama}\nTag Akademik: ${session.tagAkademik}\nVibes Belajar: ${session.vibes}`,
        start: {
          dateTime: startIso,
          timeZone: 'Asia/Jakarta',
        },
        end: {
          dateTime: endIso,
          timeZone: 'Asia/Jakarta',
        },
      }),
    }
  );

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(
      errBody?.error?.message || `Gagal menyimpan ke Google Calendar (HTTP ${response.status})`
    );
  }
  return response.json();
}
