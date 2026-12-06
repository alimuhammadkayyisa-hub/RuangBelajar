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
  collection,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { buildSessionIsoTimes, type StudySessionRecord } from '../utils/studyLogic';
import { isRegisteredFasilkomEmail, formatStudentNameFromEmail } from '../data/allowedEmails';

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

  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/calendar.events');
  provider.setCustomParameters({ prompt: 'consent' });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken || null;
  if (!accessToken) {
    throw new Error('Token akses Google Calendar tidak ditemukan dari respons OAuth.');
  }
  cachedGoogleAccessToken = accessToken;
  tokenExpiresAtMs = Date.now() + 50 * 60 * 1000;
  return accessToken;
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
 * Sign in with Google OAuth and request Google Calendar Events scope.
 * Validates @ui.ac.id email domain or registered Fasilkom student whitelist emails.
 */
export async function signInWithGoogleUiDomain(): Promise<{
  email: string;
  nama: string;
  uid: string;
  accessToken: string | null;
}> {
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/calendar.events');
  provider.setCustomParameters({
    prompt: 'select_account',
  });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const accessToken = credential?.accessToken || null;
  if (accessToken) {
    cachedGoogleAccessToken = accessToken;
    tokenExpiresAtMs = Date.now() + 50 * 60 * 1000;
  }

  const email = (result.user.email || '').trim().toLowerCase();
  if (!isRegisteredFasilkomEmail(email)) {
    await firebaseSignOut(auth);
    throw new Error(
      `Akses Ditolak: Email "${email}" belum terdaftar di whitelist mahasiswa Fasilkom UI (@ui.ac.id). Silakan gunakan akun SSO / Google UI yang terdaftar.`
    );
  }

  const resolvedNama = result.user.displayName || formatStudentNameFromEmail(email);

  // Persist user profile to Firestore using strict create-vs-update rules compliance
  const userRef = doc(db, 'users', result.user.uid);
  try {
    const existingSnap = await getDoc(userRef);
    if (!existingSnap.exists()) {
      await setDoc(userRef, {
        uid: result.user.uid,
        email,
        nama: resolvedNama,
        prodi: 'SI',
        angkatan: 2023,
        mode_terakhir: 'offline',
        streak_hari: 0,
        total_jam_belajar: 0,
        helpful_count: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        mode_terakhir: existingSnap.data()?.mode_terakhir || 'offline',
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${result.user.uid}`);
  }

  return {
    email,
    nama: resolvedNama,
    uid: result.user.uid,
    accessToken,
  };
}

/**
 * Update student profile (Nama, Jurusan/Prodi, Angkatan, Mode Terakhir) in Firestore
 * following strict firestore.rules update field whitelist.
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
  try {
    await updateDoc(userRef, {
      nama: profile.nama,
      prodi: profile.prodi,
      angkatan: profile.angkatan,
      mode_terakhir: profile.mode_terakhir,
      streak_hari: profile.streak_hari,
      total_jam_belajar: profile.total_jam_belajar,
      helpful_count: profile.helpful_count,
      updatedAt: serverTimestamp(),
    });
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
