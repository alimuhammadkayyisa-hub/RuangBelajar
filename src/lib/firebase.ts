import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCustomToken,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  collection,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { buildSessionIsoTimes, type StudySessionRecord } from '../utils/studyLogic';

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
  casUsername: string | null;
  nama: string;
  email: string | null;
  prodi: 'SI' | 'IK' | 'AI';
  angkatan: number;
  authMethod: 'ui_sso_cas' | 'google_oauth';
  uiSsoVerified: boolean;
  eligible: boolean;
  firebaseCustomTokenAuthenticated: boolean;
}

// In-memory session token & CSRF token store (NEVER stored in localStorage!)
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

/**
 * Exchanges the one-time handoff code returned by `/auth/ui/callback` for:
 * 1. A regenerated server-side session (`sessionToken`, `csrfToken`, verified claims)
 * 2. A Firebase Custom Token (`signInWithCustomToken(auth, customToken)`) when Firebase Admin signing is available
 */
export async function exchangeUiSsoHandoffCode(
  handoffCode: string
): Promise<VerifiedClientSession> {
  const cleanCode = (handoffCode || '').trim();
  if (!cleanCode) {
    throw new Error('Kode pertukaran autentikasi SSO UI tidak ditemukan.');
  }

  const response = await fetch('/auth/ui/exchange', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'RuangBareng-Auth',
    },
    credentials: 'include',
    body: JSON.stringify({ code: cleanCode }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.ok || !data.session) {
    const err = new Error(
      data.error || 'Pertukaran kode autentikasi SSO UI gagal atau telah kedaluwarsa.'
    ) as Error & { publicState?: string; code?: string };
    err.publicState = data.publicState || 'auth_failed';
    err.code = data.code || 'EXCHANGE_FAILED';
    throw err;
  }

  let firebaseCustomTokenAuthenticated = false;
  if (typeof data.firebaseCustomToken === 'string' && data.firebaseCustomToken) {
    await signInWithCustomToken(auth, data.firebaseCustomToken);
    firebaseCustomTokenAuthenticated = true;
  }

  const verifiedSession: VerifiedClientSession = {
    sessionToken: data.session.sessionId,
    csrfToken: data.session.csrfToken,
    uid: data.session.uid,
    casUsername: data.session.casUsername || null,
    nama: data.session.fullName,
    email: data.session.email || null,
    prodi: data.session.prodi || 'IK',
    angkatan: data.session.angkatan || 2023,
    authMethod: 'ui_sso_cas',
    uiSsoVerified: true,
    eligible: Boolean(data.session.eligible),
    firebaseCustomTokenAuthenticated,
  };

  setActiveMemorySession(verifiedSession);
  return verifiedSession;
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
      casUsername: data.session.casUsername || null,
      nama: data.session.fullName,
      email: data.session.email || null,
      prodi: data.session.prodi || 'IK',
      angkatan: data.session.angkatan || 2023,
      authMethod: data.session.authMethod,
      uiSsoVerified: Boolean(data.session.uiSsoVerified),
      eligible: Boolean(data.session.eligible),
      firebaseCustomTokenAuthenticated: Boolean(auth.currentUser),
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

// Connection verification per firebase-integration-rpc guidelines
export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testFirestoreConnection();

/**
 * Secondary Provider: Google OAuth Popup (Explicitly separated from SSO UI CAS).
 * Obtains a real Firebase ID Token JWT (`user.getIdToken()`) and submits it to
 * `/auth/google/verify-token` for server-side RSA-SHA256 verification.
 * Sets `authMethod: 'google_oauth'` and `uiSsoVerified: false`.
 */
export async function signInWithSecondaryGoogleOAuth(): Promise<VerifiedClientSession> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'select_account',
  });

  const result = await signInWithPopup(auth, provider);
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
        'Verifikasi token Google OAuth ditolak oleh server. Gunakan SSO Universitas Indonesia untuk akses penuh.'
    );
  }

  const verifiedSession: VerifiedClientSession = {
    sessionToken: data.session.sessionId,
    csrfToken: data.session.csrfToken,
    uid: data.session.uid,
    casUsername: null,
    nama: data.session.fullName,
    email: data.session.email || null,
    prodi: data.session.prodi || 'SI',
    angkatan: data.session.angkatan || 2023,
    authMethod: 'google_oauth',
    uiSsoVerified: false,
    eligible: Boolean(data.session.eligible),
    firebaseCustomTokenAuthenticated: true,
  };

  setActiveMemorySession(verifiedSession);
  return verifiedSession;
}

/**
 * Update student profile (Nama, Jurusan/Prodi, Angkatan, Mode Terakhir) in Firestore
 * following strict firestore.rules create/update field whitelist.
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

