import crypto from 'node:crypto';
import type { JurusanCode } from '../data/courses.ts';
import type { SessionMode } from './studyLogic.ts';

export class GoogleAuthError extends Error {
  public readonly code: string;
  public readonly httpStatus: number;

  constructor(code: string, message: string, httpStatus = 401) {
    super(message);
    this.name = 'GoogleAuthError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export interface ServerGoogleSessionRecord {
  sessionId: string;
  csrfToken: string;
  uid: string;
  fullName: string;
  email: string;
  prodi: JurusanCode;
  angkatan: number;
  mode_terakhir?: SessionMode;
  photoUrl?: string;
  onboarded?: boolean;
  authMethod: 'google_oauth';
  eligible: boolean;
  createdAtMs: number;
  expiresAtMs: number;
}

export class GoogleSessionManager {
  private readonly activeSessions = new Map<string, ServerGoogleSessionRecord>();

  public createSession(params: {
    uid: string;
    fullName: string;
    email: string;
    prodi?: JurusanCode;
    angkatan?: number;
    mode_terakhir?: SessionMode;
    photoUrl?: string;
    onboarded?: boolean;
    eligible?: boolean;
  }): ServerGoogleSessionRecord {
    const now = Date.now();
    const session: ServerGoogleSessionRecord = {
      sessionId: crypto.randomBytes(32).toString('base64url'),
      csrfToken: crypto.randomBytes(24).toString('base64url'),
      uid: params.uid,
      fullName: params.fullName,
      email: params.email,
      prodi: params.prodi || 'SI',
      angkatan: params.angkatan || 2023,
      mode_terakhir: params.mode_terakhir || 'offline',
      photoUrl: params.photoUrl,
      onboarded: Boolean(params.onboarded),
      authMethod: 'google_oauth',
      eligible: params.eligible ?? true,
      createdAtMs: now,
      expiresAtMs: now + 8 * 60 * 60 * 1000,
    };
    this.activeSessions.set(session.sessionId, session);
    return session;
  }

  public verifySession(sessionId: string): ServerGoogleSessionRecord {
    const cleanId = (sessionId || '').trim();
    const session = this.activeSessions.get(cleanId);
    if (!session) {
      throw new GoogleAuthError(
        'UNAUTHENTICATED',
        'Sesi autentikasi tidak ditemukan atau sudah berakhir.',
        401
      );
    }
    if (Date.now() > session.expiresAtMs) {
      this.activeSessions.delete(cleanId);
      throw new GoogleAuthError(
        'SESSION_EXPIRED',
        'Sesi autentikasi telah kedaluwarsa. Silakan masuk kembali.',
        401
      );
    }
    return session;
  }

  public revokeSession(sessionId: string | null): void {
    if (!sessionId) return;
    this.activeSessions.delete(sessionId.trim());
  }
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAtMs) {
    return cachedGoogleCerts.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new GoogleAuthError(
      'TOKEN_CERT_FETCH_FAILED',
      'Gagal memuat sertifikat publik Google SecureToken.',
      503
    );
  }
  const certs = (await res.json()) as Record<string, string>;
  cachedGoogleCerts = {
    certs,
    expiresAtMs: Date.now() + 55 * 60 * 1000,
  };
  return certs;
}

export async function verifyFirebaseIdTokenServerSide(params: {
  idToken: string;
  expectedProjectId: string;
  publicCertsOverride?: Record<string, string>;
}): Promise<{
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
}> {
  const rawToken = (params.idToken || '').trim();
  const parts = rawToken.split('.');
  if (parts.length !== 3) {
    throw new GoogleAuthError(
      'INVALID_ID_TOKEN',
      'Format Firebase ID Token JWT tidak valid.',
      401
    );
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
  } catch {
    throw new GoogleAuthError(
      'INVALID_ID_TOKEN',
      'Gagal mendekode header atau payload Firebase ID Token.',
      401
    );
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new GoogleAuthError(
      'INVALID_ID_TOKEN_ALG',
      'Algoritma tanda tangan Firebase ID Token harus RS256.',
      401
    );
  }

  const certs = params.publicCertsOverride || (await fetchGooglePublicCerts());
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new GoogleAuthError(
      'UNKNOWN_TOKEN_KID',
      'Key ID (kid) pada Firebase ID Token tidak dikenali.',
      401
    );
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isSignatureValid = verifier.verify(
    certPem,
    Buffer.from(signatureB64, 'base64url')
  );
  if (!isSignatureValid) {
    throw new GoogleAuthError(
      'INVALID_TOKEN_SIGNATURE',
      'Tanda tangan kriptografis Firebase ID Token tidak valid.',
      401
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp < nowSec - 30) {
    throw new GoogleAuthError(
      'EXPIRED_ID_TOKEN',
      'Firebase ID Token telah kedaluwarsa.',
      401
    );
  }

  const expectedIssuer = `https://securetoken.google.com/${params.expectedProjectId}`;
  if (payload.aud !== params.expectedProjectId || payload.iss !== expectedIssuer) {
    throw new GoogleAuthError(
      'INVALID_TOKEN_AUDIENCE',
      'Audience atau Issuer Firebase ID Token tidak sesuai dengan project RuangBareng.',
      401
    );
  }

  if (!payload.sub || !payload.sub.trim()) {
    throw new GoogleAuthError(
      'INVALID_TOKEN_SUBJECT',
      'Subject (uid) pada Firebase ID Token kosong.',
      401
    );
  }

  return {
    uid: payload.sub.trim(),
    email: payload.email ? payload.email.trim().toLowerCase() : null,
    emailVerified: Boolean(payload.email_verified),
    name: payload.name ? payload.name.trim() : null,
  };
}
