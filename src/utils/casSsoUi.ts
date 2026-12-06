import crypto from 'node:crypto';

/**
 * WEBVANGUARD — SSO Universitas Indonesia (CAS 2.0 / 3.0) & Firebase Custom Auth Architecture
 *
 * Implements:
 * 1. Environment-separated CAS Configuration (UI_SSO_CAS_BASE_URL, UI_SSO_SERVICE_URL, APP_BASE_URL, UI_SSO_ENV)
 * 2. Cryptographic Login Transaction Store with Browser-Binding Cookie Hash (Anti-Login-CSRF & Ticket Substitution Guard)
 * 3. Single-Use Service Ticket Replay Cache (SHA-256 digests only; raw tickets never logged or persisted)
 * 4. Hardened Namespace-Aware CAS XML Parser (DTD & XXE strictly disabled; rejects malformed/unexpected XML)
 * 5. Separated Identity Mapper (Ristek CSUI / SSO UI kd_org table for Fasilkom UI SI, IK, KA; zero fabricated attributes)
 * 6. Explicit Account Linking Conflict Guard (never auto-merges accounts by email string alone)
 * 7. One-Time Handoff Code Exchange (60s TTL, single-use, no tokens/tickets in URLs)
 * 8. Server-Side Session Manager (Idle timeout, absolute expiration, CSRF token, session regeneration, revocation)
 */

export type UiSsoEnvironment = 'development' | 'production';

export type UiMemberType =
  | 'mahasiswa'
  | 'dosen'
  | 'tenaga_kependidikan'
  | 'tamu';

export type UiSsoErrorCode =
  | 'MISSING_TICKET'
  | 'INVALID_TICKET'
  | 'EXPIRED_TICKET'
  | 'REPLAYED_TICKET'
  | 'INVALID_XML'
  | 'XXE_OR_DTD_FORBIDDEN'
  | 'CAS_AUTHENTICATION_FAILURE'
  | 'SERVICE_MISMATCH'
  | 'INVALID_TRANSACTION_STATE'
  | 'EXPIRED_TRANSACTION_STATE'
  | 'REPLAYED_TRANSACTION_STATE'
  | 'BROWSER_BINDING_MISMATCH'
  | 'CAS_TIMEOUT'
  | 'CAS_SERVER_UNAVAILABLE'
  | 'FIREBASE_ADMIN_FAILURE'
  | 'USER_MAPPING_FAILURE'
  | 'ACCOUNT_LINKING_CONFLICT'
  | 'MISSING_PROFILE_ATTRIBUTES'
  | 'UNAUTHORIZED_USER_ROLE'
  | 'UNAUTHORIZED_FACULTY'
  | 'INVALID_REDIRECT'
  | 'EXPIRED_APPLICATION_SESSION'
  | 'UNAUTHENTICATED_SESSION'
  | 'CSRF_VALIDATION_FAILED'
  | 'INVALID_CONFIG';

export class CasSsoError extends Error {
  public readonly code: UiSsoErrorCode;
  public readonly httpStatus: number;
  public readonly publicState:
    | 'auth_failed'
    | 'cas_unavailable'
    | 'account_not_eligible'
    | 'session_expired';

  constructor(
    code: UiSsoErrorCode,
    message: string,
    httpStatus = 401,
    publicState:
      | 'auth_failed'
      | 'cas_unavailable'
      | 'account_not_eligible'
      | 'session_expired' = 'auth_failed'
  ) {
    super(message);
    this.name = 'CasSsoError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.publicState = publicState;
  }
}

export interface CasSsoConfig {
  env: UiSsoEnvironment;
  casBaseUrl: string;
  serviceUrl: string;
  appBaseUrl: string;
}

/**
 * Official UI Organization Codes (kd_org) for Fasilkom UI
 * Reference: Ristek CSUI django-sso-ui & susunjadwal-backend kd_org mappings.
 * Faculty code 12.01 = Fakultas Ilmu Komputer (Fasilkom UI).
 */
export const UI_ORG_CODE_DIRECTORY: Record<
  string,
  {
    faculty: 'FASILKOM' | 'FT' | 'FMIPA' | 'FEB' | 'FH' | 'FIB' | 'FK' | 'FISIP' | 'FPSI';
    studyProgram: 'IK' | 'SI' | 'AI' | 'OTHER';
    programName: string;
    degree: string;
  }
> = {
  '01.00.12.01': {
    faculty: 'FASILKOM',
    studyProgram: 'IK',
    programName: 'Ilmu Komputer',
    degree: 'S1 Reguler',
  },
  '02.00.12.01': {
    faculty: 'FASILKOM',
    studyProgram: 'SI',
    programName: 'Sistem Informasi',
    degree: 'S1 Reguler',
  },
  '05.00.12.01': {
    faculty: 'FASILKOM',
    studyProgram: 'IK',
    programName: 'Ilmu Komputer',
    degree: 'S1 Kelas Internasional',
  },
  '06.00.12.01': {
    faculty: 'FASILKOM',
    studyProgram: 'AI',
    programName: 'Kecerdasan Artifisial',
    degree: 'S1 Reguler',
  },
  // Sample non-Fasilkom UI org codes to enforce strict faculty authorization boundaries
  '01.00.04.01': {
    faculty: 'FT',
    studyProgram: 'OTHER',
    programName: 'Teknik Sipil',
    degree: 'S1 Reguler',
  },
  '01.00.06.01': {
    faculty: 'FEB',
    studyProgram: 'OTHER',
    programName: 'Ilmu Ekonomi',
    degree: 'S1 Reguler',
  },
  '01.00.05.01': {
    faculty: 'FH',
    studyProgram: 'OTHER',
    programName: 'Ilmu Hukum',
    degree: 'S1 Reguler',
  },
};

/**
 * Resolve and validate CAS configuration from server environment variables.
 * Never derives URLs from untrusted request Host headers or client parameters.
 */
export function getCasConfiguration(
  envVars: Record<string, string | undefined> = process.env
): CasSsoConfig {
  const rawEnv = (envVars.UI_SSO_ENV || 'production').trim().toLowerCase();
  if (rawEnv !== 'development' && rawEnv !== 'production') {
    throw new CasSsoError(
      'INVALID_CONFIG',
      'Konfigurasi UI_SSO_ENV tidak valid. Harus bernilai development atau production.',
      500,
      'cas_unavailable'
    );
  }
  const env: UiSsoEnvironment = rawEnv;

  const defaultCasBase =
    env === 'production'
      ? 'https://sso.ui.ac.id/cas'
      : 'https://sso.ui.ac.id/cas2';

  const casBaseUrl = (
    envVars.CAS_SERVER ||
    envVars.UI_SSO_CAS_BASE_URL ||
    defaultCasBase
  )
    .trim()
    .replace(/\/+$/, '');

  // Strict environment isolation: production MUST NEVER use /cas2 or non-HTTPS
  let parsedCasUrl: URL;
  try {
    parsedCasUrl = new URL(casBaseUrl);
  } catch {
    throw new CasSsoError(
      'INVALID_CONFIG',
      'CAS_SERVER / UI_SSO_CAS_BASE_URL bukan URL yang valid.',
      500,
      'cas_unavailable'
    );
  }

  if (parsedCasUrl.protocol !== 'https:') {
    throw new CasSsoError(
      'INVALID_CONFIG',
      'CAS_SERVER / UI_SSO_CAS_BASE_URL wajib menggunakan protokol HTTPS.',
      500,
      'cas_unavailable'
    );
  }

  if (env === 'production' && parsedCasUrl.pathname.includes('/cas2')) {
    throw new CasSsoError(
      'INVALID_CONFIG',
      'Endpoint development (/cas2) dilarang digunakan pada environment production.',
      500,
      'cas_unavailable'
    );
  }

  const rawAppBase = (
    envVars.APP_BASE_URL ||
    'https://ruangbareng-kolaborasi-belajar-fasilkom-ui.ai.studio'
  )
    .trim()
    .replace(/\/+$/, '');

  let parsedAppUrl: URL;
  try {
    parsedAppUrl = new URL(rawAppBase);
  } catch {
    throw new CasSsoError(
      'INVALID_CONFIG',
      'APP_BASE_URL bukan URL yang valid.',
      500,
      'cas_unavailable'
    );
  }

  if (env === 'production' && parsedAppUrl.protocol !== 'https:') {
    throw new CasSsoError(
      'INVALID_CONFIG',
      'APP_BASE_URL pada production wajib menggunakan HTTPS.',
      500,
      'cas_unavailable'
    );
  }

  const canonicalServiceUrl = `${parsedAppUrl.origin}/auth/ui/callback`;
  const rawServiceInput = (envVars.UI_SSO_SERVICE_URL || '').trim();

  // Guard against common misconfiguration where CAS server URL or assignment snippet
  // (e.g. `SSO_UI_URL = "https://sso.ui.ac.id/cas2/"`) was pasted into UI_SSO_SERVICE_URL.
  let rawServiceUrl = rawServiceInput || canonicalServiceUrl;
  if (
    rawServiceInput.includes('SSO_UI_URL') ||
    rawServiceInput.includes('sso.ui.ac.id')
  ) {
    rawServiceUrl = canonicalServiceUrl;
  }

  let parsedServiceUrl: URL;
  try {
    parsedServiceUrl = new URL(rawServiceUrl);
  } catch {
    throw new CasSsoError(
      'INVALID_CONFIG',
      'UI_SSO_SERVICE_URL bukan URL yang valid.',
      500,
      'cas_unavailable'
    );
  }

  if (env === 'production' && parsedServiceUrl.protocol !== 'https:') {
    throw new CasSsoError(
      'INVALID_CONFIG',
      'UI_SSO_SERVICE_URL pada production wajib menggunakan HTTPS.',
      500,
      'cas_unavailable'
    );
  }

  return {
    env,
    casBaseUrl,
    serviceUrl: parsedServiceUrl.toString(),
    appBaseUrl: parsedAppUrl.toString().replace(/\/+$/, ''),
  };
}

// ============================================================================
// 2. CAS LOGIN TRANSACTION STORE & SINGLE-USE TICKET REPLAY GUARD
// ============================================================================

export interface CasAuthTransaction {
  txId: string;
  browserBindingHash: string;
  exactServiceUrl: string;
  createdAtMs: number;
  expiresAtMs: number;
  consumed: boolean;
}

const TRANSACTION_TTL_MS = 5 * 60 * 1000; // 5 minutes
const TICKET_REPLAY_TTL_MS = 15 * 60 * 1000; // 15 minutes

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

export class CasTransactionManager {
  private readonly transactions = new Map<string, CasAuthTransaction>();
  private readonly consumedTicketHashes = new Map<string, number>();

  /**
   * Initiates a new CAS authentication transaction bound to the initiating browser.
   */
  public createTransaction(
    config: CasSsoConfig,
    nowMs: number = Date.now()
  ): {
    txId: string;
    browserNonce: string;
    exactServiceUrl: string;
    casRedirectUrl: string;
  } {
    this.pruneExpired(nowMs);

    const txId = crypto.randomBytes(24).toString('hex');
    const browserNonce = crypto.randomBytes(32).toString('hex');
    const browserBindingHash = sha256Hex(browserNonce);

    // Keep exactServiceUrl 100% byte-for-byte identical to config.serviceUrl (UI_SSO_SERVICE_URL)
    // across CAS login initiation, callback reception, and /serviceValidate.
    // Transaction ID (txId) and browserNonce are bound via HttpOnly cookie rb_cas_tx & rb_cas_nonce.
    const exactServiceUrl = new URL(config.serviceUrl).toString();

    const transaction: CasAuthTransaction = {
      txId,
      browserBindingHash,
      exactServiceUrl,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + TRANSACTION_TTL_MS,
      consumed: false,
    };

    this.transactions.set(txId, transaction);

    const casLoginUrl = new URL(`${config.casBaseUrl}/login`);
    casLoginUrl.searchParams.set('service', exactServiceUrl);

    return {
      txId,
      browserNonce,
      exactServiceUrl,
      casRedirectUrl: casLoginUrl.toString(),
    };
  }

  /**
   * Validates and atomically consumes a login transaction and CAS service ticket.
   * Enforces:
   * - Ticket presence & strict Apereo CAS ST-* format
   * - Single-use ticket replay prevention (via SHA-256 digest)
   * - Transaction existence, expiration, single-use, and browser nonce binding (anti-login-CSRF)
   */
  public verifyAndConsumeCallback(params: {
    ticket: string | undefined | null;
    txId: string | undefined | null;
    browserNonceCookie: string | undefined | null;
    expectedServiceUrlOverride?: string;
    nowMs?: number;
  }): { exactServiceUrl: string; ticket: string } {
    const nowMs = params.nowMs ?? Date.now();
    this.pruneExpired(nowMs);

    const rawTicket = (params.ticket || '').trim();
    if (!rawTicket) {
      throw new CasSsoError(
        'MISSING_TICKET',
        'Service Ticket CAS tidak ditemukan pada callback.',
        400,
        'auth_failed'
      );
    }

    // Apereo CAS Protocol: Service Tickets must start with ST- and contain only safe characters
    if (
      rawTicket.length < 6 ||
      rawTicket.length > 256 ||
      !/^ST-[A-Za-z0-9._\-]+$/.test(rawTicket)
    ) {
      throw new CasSsoError(
        'INVALID_TICKET',
        'Format Service Ticket CAS tidak sah.',
        400,
        'auth_failed'
      );
    }

    const ticketHash = sha256Hex(rawTicket);
    if (this.consumedTicketHashes.has(ticketHash)) {
      throw new CasSsoError(
        'REPLAYED_TICKET',
        'Service Ticket CAS sudah pernah digunakan (Replay Attack terdeteksi).',
        401,
        'auth_failed'
      );
    }

    const rawTxId = (params.txId || '').trim();
    if (!rawTxId || !/^[a-f0-9]{48}$/.test(rawTxId)) {
      throw new CasSsoError(
        'INVALID_TRANSACTION_STATE',
        'State transaksi autentikasi CAS tidak ditemukan atau tidak valid.',
        400,
        'auth_failed'
      );
    }

    const tx = this.transactions.get(rawTxId);
    if (!tx) {
      throw new CasSsoError(
        'INVALID_TRANSACTION_STATE',
        'Transaksi autentikasi CAS tidak dikenal.',
        400,
        'auth_failed'
      );
    }

    if (tx.consumed) {
      throw new CasSsoError(
        'REPLAYED_TRANSACTION_STATE',
        'Transaksi autentikasi CAS sudah pernah dipakai.',
        401,
        'auth_failed'
      );
    }

    if (nowMs > tx.expiresAtMs) {
      tx.consumed = true;
      throw new CasSsoError(
        'EXPIRED_TRANSACTION_STATE',
        'Transaksi autentikasi CAS telah kedaluwarsa. Silakan ulangi proses login.',
        401,
        'session_expired'
      );
    }

    const browserNonce = (params.browserNonceCookie || '').trim();
    if (!browserNonce || sha256Hex(browserNonce) !== tx.browserBindingHash) {
      tx.consumed = true;
      throw new CasSsoError(
        'BROWSER_BINDING_MISMATCH',
        'Transaksi login tidak cocok dengan sesi browser yang memulai autentikasi (Anti-Login-CSRF).',
        403,
        'auth_failed'
      );
    }

    if (
      params.expectedServiceUrlOverride &&
      params.expectedServiceUrlOverride !== tx.exactServiceUrl
    ) {
      tx.consumed = true;
      throw new CasSsoError(
        'SERVICE_MISMATCH',
        'Service URL callback tidak cocok dengan Service URL saat login dimulai.',
        401,
        'auth_failed'
      );
    }

    // Atomically mark both transaction and ticket hash as consumed BEFORE outbound validation
    tx.consumed = true;
    this.consumedTicketHashes.set(ticketHash, nowMs + TICKET_REPLAY_TTL_MS);

    return {
      exactServiceUrl: tx.exactServiceUrl,
      ticket: rawTicket,
    };
  }

  private pruneExpired(nowMs: number): void {
    for (const [k, v] of this.transactions.entries()) {
      if (nowMs > v.expiresAtMs) {
        this.transactions.delete(k);
      }
    }
    for (const [hash, exp] of this.consumedTicketHashes.entries()) {
      if (nowMs > exp) {
        this.consumedTicketHashes.delete(hash);
      }
    }
  }
}

// ============================================================================
// 3. HARDENED CAS 2.0 / 3.0 XML PARSER (NO DTD / NO XXE / NAMESPACE-AWARE)
// ============================================================================

export interface CasRawParsedSuccess {
  username: string;
  attributes: Record<string, string>;
}

interface XmlElementNode {
  prefix: string;
  localName: string;
  attributes: Record<string, string>;
  children: XmlElementNode[];
  text: string;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code >= 32 && code <= 126
        ? String.fromCharCode(code)
        : '';
    })
    .replace(/&amp;/g, '&');
}

/**
 * Namespace-aware, zero-DTD, zero-XXE XML DOM tree builder for Apereo CAS responses.
 * Rejects any DTD, ENTITY, SYSTEM, PUBLIC, CDATA injection, or unbalanced tag tree.
 */
export function parseCasServiceResponseXml(xmlPayload: string): CasRawParsedSuccess {
  if (typeof xmlPayload !== 'string' || !xmlPayload.trim()) {
    throw new CasSsoError(
      'INVALID_XML',
      'Respons XML dari server CAS kosong.',
      502,
      'auth_failed'
    );
  }

  if (xmlPayload.length > 65536) {
    throw new CasSsoError(
      'INVALID_XML',
      'Ukuran respons XML dari server CAS melebihi batas keamanan (64 KB).',
      502,
      'auth_failed'
    );
  }

  // Strictly forbid DTDs, External Entities (XXE), and Processing Instructions other than <?xml ...?>
  if (
    /<!DOCTYPE/i.test(xmlPayload) ||
    /<!ENTITY/i.test(xmlPayload) ||
    /\bSYSTEM\b\s*["']/i.test(xmlPayload) ||
    /\bPUBLIC\b\s*["']/i.test(xmlPayload) ||
    /<!\[CDATA\[/i.test(xmlPayload)
  ) {
    throw new CasSsoError(
      'XXE_OR_DTD_FORBIDDEN',
      'Respons XML CAS ditolak karena mengandung deklarasi DTD atau External Entity (XXE).',
      502,
      'auth_failed'
    );
  }

  // Strip optional XML declaration and XML comments safely
  const withoutDecl = xmlPayload
    .trim()
    .replace(/^<\?xml[^?]*\?>\s*/i, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim();

  if (!withoutDecl.startsWith('<') || !withoutDecl.endsWith('>')) {
    throw new CasSsoError(
      'INVALID_XML',
      'Respons CAS bukan dokumen XML yang valid.',
      502,
      'auth_failed'
    );
  }

  // Reject any remaining processing instructions or ! declarations
  if (/<\?|<![A-Z]/i.test(withoutDecl)) {
    throw new CasSsoError(
      'INVALID_XML',
      'Respons XML CAS mengandung instruksi pemrosesan yang tidak diizinkan.',
      502,
      'auth_failed'
    );
  }

  // Tokenize XML tags and text nodes sequentially with a strict stack
  const tagRegex = /<\/?([A-Za-z_][A-Za-z0-9_.\-]*)(?::([A-Za-z_][A-Za-z0-9_.\-]*))?([^<>]*?)(\/?)>/g;
  const stack: XmlElementNode[] = [];
  let rootNode: XmlElementNode | null = null;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(withoutDecl)) !== null) {
    const fullTag = match[0];
    const isClosing = fullTag.startsWith('</');
    const isSelfClosing = match[4] === '/';
    const firstIdent = match[1];
    const secondIdent = match[2];
    const prefix = secondIdent ? firstIdent : '';
    const localName = secondIdent ? secondIdent : firstIdent;
    const rawAttrs = match[3] || '';

    const textBefore = withoutDecl.slice(lastIndex, match.index);
    if (textBefore.includes('<') || textBefore.includes('>')) {
      throw new CasSsoError(
        'INVALID_XML',
        'Struktur tag XML CAS rusak (unbalanced angle brackets).',
        502,
        'auth_failed'
      );
    }

    if (stack.length > 0 && textBefore.trim()) {
      stack[stack.length - 1].text += decodeXmlEntities(textBefore.trim());
    } else if (stack.length === 0 && textBefore.trim()) {
      throw new CasSsoError(
        'INVALID_XML',
        'Terdapat teks di luar elemen root XML CAS.',
        502,
        'auth_failed'
      );
    }

    lastIndex = tagRegex.lastIndex;

    if (isClosing) {
      if (isSelfClosing || rawAttrs.trim().length > 0) {
        throw new CasSsoError(
          'INVALID_XML',
          'Tag penutup XML CAS tidak valid.',
          502,
          'auth_failed'
        );
      }
      const top = stack.pop();
      if (!top || top.localName !== localName || top.prefix !== prefix) {
        throw new CasSsoError(
          'INVALID_XML',
          `Tag XML CAS tidak seimbang: menemukan </${prefix ? `${prefix}:` : ''}${localName}>.`,
          502,
          'auth_failed'
        );
      }
      if (stack.length === 0) {
        if (rootNode !== null) {
          throw new CasSsoError(
            'INVALID_XML',
            'Dokumen XML CAS memiliki lebih dari satu elemen root.',
            502,
            'auth_failed'
          );
        }
        rootNode = top;
      }
    } else {
      // Parse element attributes
      const attrs: Record<string, string> = {};
      const attrRegex = /([A-Za-z_][A-Za-z0-9_:.\-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let attrMatch: RegExpExecArray | null;
      while ((attrMatch = attrRegex.exec(rawAttrs)) !== null) {
        attrs[attrMatch[1]] = decodeXmlEntities(attrMatch[2] ?? attrMatch[3] ?? '');
      }

      const newNode: XmlElementNode = {
        prefix,
        localName,
        attributes: attrs,
        children: [],
        text: '',
      };

      if (stack.length > 0) {
        stack[stack.length - 1].children.push(newNode);
      }

      if (isSelfClosing) {
        if (stack.length === 0) {
          if (rootNode !== null) {
            throw new CasSsoError(
              'INVALID_XML',
              'Dokumen XML CAS memiliki lebih dari satu elemen root.',
              502,
              'auth_failed'
            );
          }
          rootNode = newNode;
        }
      } else {
        if (stack.length >= 16) {
          throw new CasSsoError(
            'INVALID_XML',
            'Kedalaman elemen XML CAS melebihi batas keamanan.',
            502,
            'auth_failed'
          );
        }
        stack.push(newNode);
      }
    }
  }

  if (
    stack.length !== 0 ||
    !rootNode ||
    withoutDecl.slice(lastIndex).trim().length > 0
  ) {
    throw new CasSsoError(
      'INVALID_XML',
      'Dokumen XML CAS tidak tertutup dengan benar.',
      502,
      'auth_failed'
    );
  }

  // Validate CAS Namespace on root element <cas:serviceResponse>
  if (rootNode.localName !== 'serviceResponse') {
    throw new CasSsoError(
      'INVALID_XML',
      `Elemen root XML bukan serviceResponse (ditemukan: ${rootNode.localName}).`,
      502,
      'auth_failed'
    );
  }

  const nsAttrKey = rootNode.prefix ? `xmlns:${rootNode.prefix}` : 'xmlns';
  const nsUri = rootNode.attributes[nsAttrKey];
  if (nsUri && nsUri !== 'http://www.yale.edu/tp/cas') {
    throw new CasSsoError(
      'INVALID_XML',
      `Namespace XML CAS tidak dikenal: ${nsUri}.`,
      502,
      'auth_failed'
    );
  }

  // Check for <cas:authenticationFailure>
  const failureNode = rootNode.children.find(
    (c) => c.localName === 'authenticationFailure'
  );
  if (failureNode) {
    const casCode = (failureNode.attributes.code || 'AUTHENTICATION_FAILURE').toUpperCase();
    if (casCode === 'INVALID_SERVICE' || casCode.includes('SERVICE NOT ALLOWED')) {
      throw new CasSsoError(
        'SERVICE_MISMATCH',
        'Validasi tiket CAS ditolak: Service URL tidak cocok atau belum di-whitelist pada CAS UI (INVALID_SERVICE / Service not allowed to validate tickets).',
        401,
        'cas_unavailable'
      );
    }
    if (casCode === 'EXPIRED_TICKET') {
      throw new CasSsoError(
        'EXPIRED_TICKET',
        'Service Ticket CAS telah kedaluwarsa.',
        401,
        'auth_failed'
      );
    }
    throw new CasSsoError(
      'CAS_AUTHENTICATION_FAILURE',
      `Validasi CAS gagal dengan kode: ${casCode}.`,
      401,
      'auth_failed'
    );
  }

  // Require <cas:authenticationSuccess>
  const successNode = rootNode.children.find(
    (c) => c.localName === 'authenticationSuccess'
  );
  if (!successNode) {
    throw new CasSsoError(
      'INVALID_XML',
      'Respons CAS tidak memiliki elemen authenticationSuccess maupun authenticationFailure.',
      502,
      'auth_failed'
    );
  }

  const userNode = successNode.children.find((c) => c.localName === 'user');
  const username = (userNode?.text || '').trim();
  if (!username || !/^[A-Za-z0-9._\-]{2,64}$/.test(username)) {
    throw new CasSsoError(
      'USER_MAPPING_FAILURE',
      'Elemen <cas:user> kosong atau memiliki format username yang tidak valid.',
      401,
      'auth_failed'
    );
  }

  // Extract attributes from <cas:attributes> (or direct children per CAS 2.0 custom extensions)
  const extractedAttrs: Record<string, string> = {};
  const attributesContainer = successNode.children.find(
    (c) => c.localName === 'attributes'
  );
  if (attributesContainer) {
    for (const attrChild of attributesContainer.children) {
      if (attrChild.text.trim()) {
        extractedAttrs[attrChild.localName] = attrChild.text.trim();
      }
    }
  }
  for (const child of successNode.children) {
    if (
      child.localName !== 'user' &&
      child.localName !== 'attributes' &&
      child.localName !== 'proxyGrantingTicket' &&
      child.localName !== 'proxies' &&
      child.text.trim() &&
      !extractedAttrs[child.localName]
    ) {
      extractedAttrs[child.localName] = child.text.trim();
    }
  }

  return {
    username: username.toLowerCase(),
    attributes: extractedAttrs,
  };
}

/**
 * Server-to-Server HTTPS validation against CAS `/serviceValidate`
 */
export async function validateCasTicketServerToServer(params: {
  config: CasSsoConfig;
  ticket: string;
  exactServiceUrl: string;
  fetchImpl?: typeof fetch;
}): Promise<CasRawParsedSuccess> {
  const fetchFn = params.fetchImpl || fetch;
  const validateUrl = new URL(`${params.config.casBaseUrl}/serviceValidate`);
  validateUrl.searchParams.set('service', params.exactServiceUrl);
  validateUrl.searchParams.set('ticket', params.ticket);

  let response: Response;
  try {
    response = await fetchFn(validateUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/xml, text/xml',
        'User-Agent': 'RuangBareng-FasilkomUI-CAS-Client/2.0',
      },
      signal: AbortSignal.timeout(5000),
    });
  } catch (err: unknown) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' ||
        err.name === 'AbortError' ||
        err.message.toLowerCase().includes('timeout'));
    if (isTimeout) {
      throw new CasSsoError(
        'CAS_TIMEOUT',
        'Permintaan validasi tiket ke server SSO UI melebihi batas waktu (timeout).',
        504,
        'cas_unavailable'
      );
    }
    throw new CasSsoError(
      'CAS_SERVER_UNAVAILABLE',
      'Server SSO Universitas Indonesia tidak dapat dihubungi.',
      503,
      'cas_unavailable'
    );
  }

  if (!response.ok) {
    throw new CasSsoError(
      'CAS_SERVER_UNAVAILABLE',
      `Server SSO UI mengembalikan status HTTP ${response.status}.`,
      502,
      'cas_unavailable'
    );
  }

  const xmlText = await response.text();
  return parseCasServiceResponseXml(xmlText);
}

// ============================================================================
// 4. SEPARATED USER IDENTITY MAPPER & AUTHORIZATION ENGINE (PHASE 4 & PHASE 6)
// ============================================================================

export interface VerifiedUiSsoClaims {
  ui_sso_verified: true;
  auth_method: 'ui_sso_cas';
  cas_username: string;
  ui_member_type?: UiMemberType;
  ui_faculty?: string;
  ui_study_program?: 'IK' | 'SI' | 'AI' | 'OTHER';
  ui_org_code?: string;
}

export interface MappedCasUserIdentity {
  /** Stable, deterministic Firebase UID derived solely from verified CAS username */
  uid: string;
  casUsername: string;
  /** Only populated if explicitly returned by CAS attributes (never fabricated from username!) */
  fullName: string | null;
  /** Only populated if explicitly returned and verified by CAS attributes (never fabricated!) */
  verifiedEmail: string | null;
  memberType: UiMemberType | null;
  faculty: string | null;
  studyProgram: 'IK' | 'SI' | 'AI' | 'OTHER' | null;
  orgCode: string | null;
  /** Optional angkatan derived from NPM prefix without storing raw NPM/NIP PII */
  derivedAngkatan: number | null;
  claims: VerifiedUiSsoClaims;
  authorization: {
    eligible: boolean;
    reasonCode:
      | 'ELIGIBLE_FASILKOM_STUDENT'
      | 'ELIGIBLE_ADMIN_ALLOWLIST'
      | 'ROLE_NOT_STUDENT'
      | 'FACULTY_NOT_FASILKOM'
      | 'MISSING_ROLE_OR_FACULTY_ATTRIBUTES';
  };
}

/**
 * Maps raw CAS response attributes to a verified user identity and evaluates authorization.
 * strictly adheres to Phase 4 & Phase 6 rules:
 * - Never invents or derives email or full name from username if CAS did not provide them.
 * - Never persists raw NPM or NIP PII.
 * - Never assumes role='mahasiswa' or faculty='FASILKOM' when attributes are missing.
 */
export function mapCasAttributesToIdentity(
  casSuccess: CasRawParsedSuccess,
  options: {
    adminApprovedAllowlist?: ReadonlyMap<
      string,
      {
        fullName: string;
        studyProgram: 'IK' | 'SI' | 'AI';
        angkatan?: number;
      }
    >;
  } = {}
): MappedCasUserIdentity {
  const cleanUsername = (casSuccess.username || '').trim().toLowerCase();
  if (!cleanUsername || !/^[a-z0-9._\-]{2,64}$/.test(cleanUsername)) {
    throw new CasSsoError(
      'USER_MAPPING_FAILURE',
      'Username CAS tidak valid untuk pemetaan identitas.',
      401,
      'auth_failed'
    );
  }

  // Deterministic, immutable Firebase UID per CAS username
  const safeUidSlug = cleanUsername.replace(/[^a-z0-9_\-]/g, '_').slice(0, 96);
  const uid = `ui-cas-${safeUidSlug}`;

  const attrs = casSuccess.attributes || {};

  // 1. Extract Full Name ONLY if explicitly returned by CAS
  const rawName = (attrs.ldap_cn || attrs.nama || attrs.cn || attrs.displayName || '').trim();
  const fullName = rawName.length >= 2 ? rawName.slice(0, 100) : null;

  // 2. Extract Official Email ONLY if explicitly returned by CAS and valid
  const rawEmail = (attrs.email || attrs.mail || '').trim().toLowerCase();
  const verifiedEmail =
    rawEmail && /^[^\s@]+@(?:[a-z0-9-]+\.)*ui\.ac\.id$/.test(rawEmail)
      ? rawEmail
      : null;

  // 3. Extract Role (peran_user) ONLY if explicitly returned by CAS
  const rawRole = (attrs.peran_user || attrs.role || '').trim().toLowerCase();
  let memberType: UiMemberType | null = null;
  if (rawRole === 'mahasiswa' || rawRole === 'student') {
    memberType = 'mahasiswa';
  } else if (rawRole === 'dosen' || rawRole === 'lecturer' || rawRole === 'faculty') {
    memberType = 'dosen';
  } else if (
    rawRole === 'staff' ||
    rawRole === 'tendik' ||
    rawRole === 'tenaga_kependidikan' ||
    rawRole === 'employee'
  ) {
    memberType = 'tenaga_kependidikan';
  } else if (rawRole === 'tamu' || rawRole === 'guest' || rawRole === 'external') {
    memberType = 'tamu';
  }

  // 4. Extract Organization / Faculty / Study Program from kd_org or explicit attributes
  const rawKdOrg = (attrs.kd_org || '').trim();
  const orgEntry = rawKdOrg ? UI_ORG_CODE_DIRECTORY[rawKdOrg] : undefined;

  let faculty: string | null = null;
  let studyProgram: 'IK' | 'SI' | 'AI' | 'OTHER' | null = null;

  if (orgEntry) {
    faculty = orgEntry.faculty;
    studyProgram = orgEntry.studyProgram;
  } else if (rawKdOrg && rawKdOrg.endsWith('.12.01')) {
    faculty = 'FASILKOM';
    studyProgram = 'IK';
  } else {
    const explicitFaculty = (attrs.faculty || attrs.fakultas || '').trim().toUpperCase();
    if (explicitFaculty) {
      faculty =
        explicitFaculty.includes('ILMU KOMPUTER') || explicitFaculty === 'FASILKOM'
          ? 'FASILKOM'
          : explicitFaculty;
    }
    const explicitProdi = (attrs.study_program || attrs.prodi || '').trim().toUpperCase();
    if (explicitProdi === 'IK' || explicitProdi === 'ILMU KOMPUTER') {
      studyProgram = 'IK';
    } else if (explicitProdi === 'SI' || explicitProdi === 'SISTEM INFORMASI') {
      studyProgram = 'SI';
    } else if (
      explicitProdi === 'KA' ||
      explicitProdi === 'AI' ||
      explicitProdi === 'KECERDASAN ARTIFISIAL'
    ) {
      studyProgram = 'AI';
    }
  }

  // 5. Derive angkatan year from 2-digit NPM prefix in memory WITHOUT storing raw NPM/NIP
  let derivedAngkatan: number | null = null;
  const rawNpm = (attrs.npm || '').trim();
  if (/^\d{10}$/.test(rawNpm)) {
    const yy = Number(rawNpm.slice(0, 2));
    if (yy >= 18 && yy <= 30) {
      derivedAngkatan = 2000 + yy;
    }
  }

  // 6. Build Custom Claims (ONLY include claims whose source attributes were genuinely verified!)
  const claims: VerifiedUiSsoClaims = {
    ui_sso_verified: true,
    auth_method: 'ui_sso_cas',
    cas_username: cleanUsername,
  };
  if (memberType) {
    claims.ui_member_type = memberType;
  }
  if (faculty) {
    claims.ui_faculty = faculty;
  }
  if (studyProgram) {
    claims.ui_study_program = studyProgram;
  }
  if (rawKdOrg) {
    claims.ui_org_code = rawKdOrg;
  }

  // 7. Evaluate Authorization (Student of Fasilkom UI OR Administrator-Approved Allowlist)
  const allowlistEntry = options.adminApprovedAllowlist?.get(cleanUsername);

  if (memberType && memberType !== 'mahasiswa') {
    return {
      uid,
      casUsername: cleanUsername,
      fullName,
      verifiedEmail,
      memberType,
      faculty,
      studyProgram,
      orgCode: rawKdOrg || null,
      derivedAngkatan,
      claims,
      authorization: {
        eligible: false,
        reasonCode: 'ROLE_NOT_STUDENT',
      },
    };
  }

  if (faculty && faculty !== 'FASILKOM') {
    return {
      uid,
      casUsername: cleanUsername,
      fullName,
      verifiedEmail,
      memberType,
      faculty,
      studyProgram,
      orgCode: rawKdOrg || null,
      derivedAngkatan,
      claims,
      authorization: {
        eligible: false,
        reasonCode: 'FACULTY_NOT_FASILKOM',
      },
    };
  }

  if (memberType === 'mahasiswa' && faculty === 'FASILKOM') {
    return {
      uid,
      casUsername: cleanUsername,
      fullName,
      verifiedEmail,
      memberType,
      faculty,
      studyProgram: studyProgram && studyProgram !== 'OTHER' ? studyProgram : 'IK',
      orgCode: rawKdOrg || null,
      derivedAngkatan,
      claims,
      authorization: {
        eligible: true,
        reasonCode: 'ELIGIBLE_FASILKOM_STUDENT',
      },
    };
  }

  // Fallback ONLY if explicitly approved by Administrator in the managed allowlist
  if (allowlistEntry) {
    return {
      uid,
      casUsername: cleanUsername,
      fullName: fullName || allowlistEntry.fullName,
      verifiedEmail,
      memberType: memberType || 'mahasiswa',
      faculty: faculty || 'FASILKOM',
      studyProgram:
        studyProgram && studyProgram !== 'OTHER'
          ? studyProgram
          : allowlistEntry.studyProgram,
      orgCode: rawKdOrg || null,
      derivedAngkatan: derivedAngkatan || allowlistEntry.angkatan || null,
      claims,
      authorization: {
        eligible: true,
        reasonCode: 'ELIGIBLE_ADMIN_ALLOWLIST',
      },
    };
  }

  // Fail closed when role or faculty attributes are missing and user is not in admin allowlist
  return {
    uid,
    casUsername: cleanUsername,
    fullName,
    verifiedEmail,
    memberType,
    faculty,
    studyProgram,
    orgCode: rawKdOrg || null,
    derivedAngkatan,
    claims,
    authorization: {
      eligible: false,
      reasonCode: 'MISSING_ROLE_OR_FACULTY_ATTRIBUTES',
    },
  };
}

// ============================================================================
// 5. ACCOUNT LINKING REGISTRY & ONE-TIME HANDOFF EXCHANGE
// ============================================================================

export interface RegisteredAccountRecord {
  uid: string;
  authMethod: 'ui_sso_cas' | 'google_oauth';
  casUsername?: string;
  verifiedEmail?: string;
  explicitlyLinkedUids: string[];
}

export class AccountLinkingGuard {
  private readonly accountsByUid = new Map<string, RegisteredAccountRecord>();
  private readonly uidsByEmail = new Map<string, Set<string>>();

  public registerOrVerifyAccount(params: {
    uid: string;
    authMethod: 'ui_sso_cas' | 'google_oauth';
    casUsername?: string;
    verifiedEmail?: string | null;
  }): void {
    const email = (params.verifiedEmail || '').trim().toLowerCase();
    if (email) {
      const existingUids = this.uidsByEmail.get(email);
      if (existingUids) {
        for (const existingUid of existingUids) {
          if (existingUid !== params.uid) {
            const existingAcc = this.accountsByUid.get(existingUid);
            const isExplicitlyLinked =
              existingAcc?.explicitlyLinkedUids.includes(params.uid) ?? false;
            if (!isExplicitlyLinked) {
              throw new CasSsoError(
                'ACCOUNT_LINKING_CONFLICT',
                'Email ini telah terdaftar pada metode login lain (Google OAuth). Penggabungan akun otomatis ditolak demi keamanan; lakukan penautan akun secara eksplisit.',
                409,
                'auth_failed'
              );
            }
          }
        }
      }
    }

    const existing = this.accountsByUid.get(params.uid);
    this.accountsByUid.set(params.uid, {
      uid: params.uid,
      authMethod: params.authMethod,
      casUsername: params.casUsername,
      verifiedEmail: email || undefined,
      explicitlyLinkedUids: existing?.explicitlyLinkedUids || [],
    });

    if (email) {
      let set = this.uidsByEmail.get(email);
      if (!set) {
        set = new Set();
        this.uidsByEmail.set(email, set);
      }
      set.add(params.uid);
    }
  }

  public explicitlyLinkAccounts(primaryUid: string, secondaryUid: string): void {
    const a = this.accountsByUid.get(primaryUid);
    const b = this.accountsByUid.get(secondaryUid);
    if (a && !a.explicitlyLinkedUids.includes(secondaryUid)) {
      a.explicitlyLinkedUids.push(secondaryUid);
    }
    if (b && !b.explicitlyLinkedUids.includes(primaryUid)) {
      b.explicitlyLinkedUids.push(primaryUid);
    }
  }
}

export interface HandoffRecord {
  code: string;
  browserBindingHash: string;
  identity: MappedCasUserIdentity;
  createdAtMs: number;
  expiresAtMs: number;
  consumed: boolean;
}

export interface ActiveApplicationSession {
  sessionId: string;
  csrfToken: string;
  uid: string;
  casUsername: string | null;
  fullName: string;
  email: string | null;
  prodi: 'SI' | 'IK' | 'AI';
  angkatan: number;
  authMethod: 'ui_sso_cas' | 'google_oauth';
  uiSsoVerified: boolean;
  claims: VerifiedUiSsoClaims | { ui_sso_verified: false; auth_method: 'google_oauth' };
  eligible: boolean;
  createdAtMs: number;
  lastActiveAtMs: number;
  expiresAtMs: number;
  revoked: boolean;
}

const HANDOFF_TTL_MS = 60 * 1000; // 60 seconds one-time handoff window
const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes idle timeout
const SESSION_ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000; // 8 hours absolute expiration

export class SessionAndHandoffManager {
  private readonly handoffs = new Map<string, HandoffRecord>();
  private readonly sessions = new Map<string, ActiveApplicationSession>();

  /**
   * Issues a short-lived (60s), single-use handoff code after CAS ticket validation succeeds.
   */
  public createHandoffCode(
    identity: MappedCasUserIdentity,
    browserNonce: string,
    nowMs: number = Date.now()
  ): string {
    if (!identity.authorization.eligible) {
      throw new CasSsoError(
        identity.authorization.reasonCode === 'FACULTY_NOT_FASILKOM'
          ? 'UNAUTHORIZED_FACULTY'
          : identity.authorization.reasonCode === 'ROLE_NOT_STUDENT'
            ? 'UNAUTHORIZED_USER_ROLE'
            : 'MISSING_PROFILE_ATTRIBUTES',
        `Akun SSO UI tidak memenuhi syarat akses (${identity.authorization.reasonCode}).`,
        403,
        'account_not_eligible'
      );
    }

    const code = crypto.randomBytes(32).toString('hex');
    this.handoffs.set(code, {
      code,
      browserBindingHash: sha256Hex(browserNonce),
      identity,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + HANDOFF_TTL_MS,
      consumed: false,
    });
    return code;
  }

  /**
   * Exchanges a one-time handoff code for a regenerated application session.
   */
  public exchangeHandoffCodeForSession(params: {
    code: string | undefined | null;
    browserNonceCookie: string | undefined | null;
    nowMs?: number;
  }): {
    session: ActiveApplicationSession;
    identity: MappedCasUserIdentity;
  } {
    const nowMs = params.nowMs ?? Date.now();
    const cleanCode = (params.code || '').trim();
    if (!cleanCode || !/^[a-f0-9]{64}$/.test(cleanCode)) {
      throw new CasSsoError(
        'INVALID_TRANSACTION_STATE',
        'Kode pertukaran autentikasi (handoff code) tidak valid.',
        400,
        'auth_failed'
      );
    }

    const record = this.handoffs.get(cleanCode);
    if (!record) {
      throw new CasSsoError(
        'INVALID_TRANSACTION_STATE',
        'Kode pertukaran autentikasi tidak ditemukan.',
        401,
        'auth_failed'
      );
    }

    if (record.consumed) {
      throw new CasSsoError(
        'REPLAYED_TRANSACTION_STATE',
        'Kode pertukaran autentikasi sudah pernah ditukarkan (one-time use).',
        401,
        'auth_failed'
      );
    }

    if (nowMs > record.expiresAtMs) {
      record.consumed = true;
      throw new CasSsoError(
        'EXPIRED_TRANSACTION_STATE',
        'Kode pertukaran autentikasi telah kedaluwarsa (60 detik).',
        401,
        'session_expired'
      );
    }

    const browserNonce = (params.browserNonceCookie || '').trim();
    if (!browserNonce || sha256Hex(browserNonce) !== record.browserBindingHash) {
      record.consumed = true;
      throw new CasSsoError(
        'BROWSER_BINDING_MISMATCH',
        'Browser tidak cocok dengan transaksi handoff SSO UI.',
        403,
        'auth_failed'
      );
    }

    record.consumed = true;

    const identity = record.identity;
    const session = this.createRegeneratedSession({
      uid: identity.uid,
      casUsername: identity.casUsername,
      fullName: identity.fullName || identity.casUsername,
      email: identity.verifiedEmail,
      prodi:
        identity.studyProgram === 'SI' ||
        identity.studyProgram === 'IK' ||
        identity.studyProgram === 'AI'
          ? identity.studyProgram
          : 'IK',
      angkatan: identity.derivedAngkatan || 2023,
      authMethod: 'ui_sso_cas',
      uiSsoVerified: true,
      claims: identity.claims,
      eligible: identity.authorization.eligible,
      nowMs,
    });

    return { session, identity };
  }

  /**
   * Creates a regenerated session with fresh cryptographic sessionId and csrfToken.
   */
  public createRegeneratedSession(params: {
    uid: string;
    casUsername: string | null;
    fullName: string;
    email: string | null;
    prodi: 'SI' | 'IK' | 'AI';
    angkatan: number;
    authMethod: 'ui_sso_cas' | 'google_oauth';
    uiSsoVerified: boolean;
    claims: VerifiedUiSsoClaims | { ui_sso_verified: false; auth_method: 'google_oauth' };
    eligible: boolean;
    nowMs?: number;
  }): ActiveApplicationSession {
    const nowMs = params.nowMs ?? Date.now();
    const sessionId = crypto.randomBytes(32).toString('hex');
    const csrfToken = crypto.randomBytes(24).toString('hex');

    const session: ActiveApplicationSession = {
      sessionId,
      csrfToken,
      uid: params.uid,
      casUsername: params.casUsername,
      fullName: params.fullName,
      email: params.email,
      prodi: params.prodi,
      angkatan: params.angkatan,
      authMethod: params.authMethod,
      uiSsoVerified: params.uiSsoVerified,
      claims: params.claims,
      eligible: params.eligible,
      createdAtMs: nowMs,
      lastActiveAtMs: nowMs,
      expiresAtMs: nowMs + SESSION_ABSOLUTE_TIMEOUT_MS,
      revoked: false,
    };

    this.sessions.set(sessionId, session);
    return session;
  }

  /**
   * Verifies an active session token, checking revocation, absolute expiration, and idle timeout.
   */
  public verifySession(
    sessionId: string | undefined | null,
    options: {
      requireCsrfToken?: string | undefined | null;
      requireUiSsoVerified?: boolean;
      nowMs?: number;
    } = {}
  ): ActiveApplicationSession {
    const nowMs = options.nowMs ?? Date.now();
    const cleanId = (sessionId || '').trim();
    if (!cleanId) {
      throw new CasSsoError(
        'UNAUTHENTICATED_SESSION',
        'Akses ditolak: Anda belum masuk ke sesi terverifikasi.',
        401,
        'auth_failed'
      );
    }

    const session = this.sessions.get(cleanId);
    if (!session || session.revoked) {
      throw new CasSsoError(
        'EXPIRED_APPLICATION_SESSION',
        'Sesi aplikasi tidak valid atau telah dicabut (logged out).',
        401,
        'session_expired'
      );
    }

    if (nowMs > session.expiresAtMs) {
      session.revoked = true;
      throw new CasSsoError(
        'EXPIRED_APPLICATION_SESSION',
        'Sesi aplikasi telah melewati batas waktu maksimum (absolute timeout).',
        401,
        'session_expired'
      );
    }

    if (nowMs - session.lastActiveAtMs > SESSION_IDLE_TIMEOUT_MS) {
      session.revoked = true;
      throw new CasSsoError(
        'EXPIRED_APPLICATION_SESSION',
        'Sesi aplikasi telah berakhir karena tidak aktif (idle timeout).',
        401,
        'session_expired'
      );
    }

    if (options.requireCsrfToken !== undefined) {
      const providedCsrf = (options.requireCsrfToken || '').trim();
      if (!providedCsrf || providedCsrf !== session.csrfToken) {
        throw new CasSsoError(
          'CSRF_VALIDATION_FAILED',
          'Token CSRF tidak cocok atau tidak disertakan.',
          403,
          'auth_failed'
        );
      }
    }

    if (options.requireUiSsoVerified && !session.uiSsoVerified) {
      throw new CasSsoError(
        'UNAUTHORIZED_USER_ROLE',
        'Operasi ini mewajibkan autentikasi terverifikasi melalui CAS SSO Universitas Indonesia.',
        403,
        'account_not_eligible'
      );
    }

    if (!session.eligible) {
      throw new CasSsoError(
        'UNAUTHORIZED_USER_ROLE',
        'Akun Anda tidak memiliki otorisasi Mahasiswa Fasilkom UI.',
        403,
        'account_not_eligible'
      );
    }

    session.lastActiveAtMs = nowMs;
    return session;
  }

  public revokeSession(sessionId: string | undefined | null): boolean {
    const cleanId = (sessionId || '').trim();
    if (!cleanId) return false;
    const session = this.sessions.get(cleanId);
    if (!session) return false;
    session.revoked = true;
    this.sessions.delete(cleanId);
    return true;
  }
}

// ============================================================================
// 6. FIREBASE CUSTOM TOKEN MINTER (RS256)
// ============================================================================

/**
 * Mints a signed Firebase Custom Token (RFC 7519 RS256 JWT) for `signInWithCustomToken(auth, token)`
 * using server-side service account credentials from `process.env`.
 * Never uses client-supplied claims; rejects reserved Firebase claim names.
 */
export function mintFirebaseCustomToken(params: {
  uid: string;
  claims: VerifiedUiSsoClaims;
  serviceAccountEmail?: string;
  serviceAccountPrivateKey?: string;
  nowSeconds?: number;
}): string {
  const clientEmail = (params.serviceAccountEmail || '').trim();
  const rawPrivateKey = (params.serviceAccountPrivateKey || '')
    .trim()
    .replace(/\\n/g, '\n');

  if (!clientEmail || !rawPrivateKey) {
    throw new CasSsoError(
      'FIREBASE_ADMIN_FAILURE',
      'Penandatanganan Firebase Custom Token membutuhkan izin IAM iam.serviceAccounts.signBlob pada proyek pengguna (tidak tersedia pada Google-hosted AI Studio Starter Tier).',
      503,
      'cas_unavailable'
    );
  }

  if (!params.uid || params.uid.length > 128) {
    throw new CasSsoError(
      'FIREBASE_ADMIN_FAILURE',
      'UID Firebase harus memiliki panjang antara 1 hingga 128 karakter.',
      500,
      'auth_failed'
    );
  }

  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const header = {
    alg: 'RS256',
    typ: 'JWT',
  };

  const payload = {
    iss: clientEmail,
    sub: clientEmail,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: nowSec,
    exp: nowSec + 3600,
    uid: params.uid,
    claims: {
      ui_sso_verified: true,
      auth_method: 'ui_sso_cas',
      cas_username: params.claims.cas_username,
      ...(params.claims.ui_member_type
        ? { ui_member_type: params.claims.ui_member_type }
        : {}),
      ...(params.claims.ui_faculty ? { ui_faculty: params.claims.ui_faculty } : {}),
      ...(params.claims.ui_study_program
        ? { ui_study_program: params.claims.ui_study_program }
        : {}),
      ...(params.claims.ui_org_code ? { ui_org_code: params.claims.ui_org_code } : {}),
    },
  };

  const base64UrlEncode = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj), 'utf8')
      .toString('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

  const signingInput = `${base64UrlEncode(header)}.${base64UrlEncode(payload)}`;

  try {
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    signer.end();
    const signature = signer
      .sign(rawPrivateKey, 'base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    return `${signingInput}.${signature}`;
  } catch {
    throw new CasSsoError(
      'FIREBASE_ADMIN_FAILURE',
      'Gagal menandatangani Firebase Custom Token menggunakan kunci privat Service Account.',
      500,
      'cas_unavailable'
    );
  }
}

// ============================================================================
// 7. SERVER-SIDE FIREBASE ID TOKEN VERIFIER (ZERO-IAM GOOGLE PUBLIC CERTS)
// ============================================================================

let cachedGooglePublicCerts: {
  certs: Record<string, string>;
  expiresAtMs: number;
} | null = null;

async function getGoogleSecureTokenCerts(
  fetchImpl: typeof fetch = fetch
): Promise<Record<string, string>> {
  if (cachedGooglePublicCerts && Date.now() < cachedGooglePublicCerts.expiresAtMs) {
    return cachedGooglePublicCerts.certs;
  }
  const res = await fetchImpl(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(5000) }
  );
  if (!res.ok) {
    throw new CasSsoError(
      'FIREBASE_ADMIN_FAILURE',
      'Gagal mengambil sertifikat publik Google SecureToken untuk memverifikasi Firebase ID Token.',
      503,
      'cas_unavailable'
    );
  }
  const certs = (await res.json()) as Record<string, string>;
  cachedGooglePublicCerts = {
    certs,
    expiresAtMs: Date.now() + 3600 * 1000,
  };
  return certs;
}

export interface VerifiedFirebaseIdTokenPayload {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  signInProvider: string;
  uiSsoVerified: boolean;
}

/**
 * Cryptographically verifies a Firebase ID Token (RS256 JWT) on the server without needing IAM roles.
 */
export async function verifyFirebaseIdTokenServerSide(params: {
  idToken: string;
  expectedProjectId: string;
  publicCertsOverride?: Record<string, string>;
  nowSeconds?: number;
}): Promise<VerifiedFirebaseIdTokenPayload> {
  const rawToken = (params.idToken || '').trim();
  const parts = rawToken.split('.');
  if (parts.length !== 3) {
    throw new CasSsoError(
      'UNAUTHENTICATED_SESSION',
      'Format Firebase ID Token tidak valid (bukan JWT 3-segmen).',
      401,
      'auth_failed'
    );
  }

  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new CasSsoError(
      'UNAUTHENTICATED_SESSION',
      'Header atau payload Firebase ID Token tidak dapat didekode.',
      401,
      'auth_failed'
    );
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new CasSsoError(
      'UNAUTHENTICATED_SESSION',
      'Algoritma tanda tangan Firebase ID Token harus RS256 dengan kid.',
      401,
      'auth_failed'
    );
  }

  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp || 0);
  const iat = Number(payload.iat || 0);
  const aud = String(payload.aud || '');
  const iss = String(payload.iss || '');
  const sub = String(payload.sub || '').trim();

  if (!exp || nowSec >= exp) {
    throw new CasSsoError(
      'EXPIRED_APPLICATION_SESSION',
      'Firebase ID Token telah kedaluwarsa.',
      401,
      'session_expired'
    );
  }

  if (!iat || iat > nowSec + 300) {
    throw new CasSsoError(
      'UNAUTHENTICATED_SESSION',
      'Waktu penerbitan (iat) Firebase ID Token tidak valid.',
      401,
      'auth_failed'
    );
  }

  if (
    aud !== params.expectedProjectId ||
    iss !== `https://securetoken.google.com/${params.expectedProjectId}`
  ) {
    throw new CasSsoError(
      'UNAUTHENTICATED_SESSION',
      'Issuer atau Audience Firebase ID Token tidak cocok dengan proyek Firebase aplikasi.',
      401,
      'auth_failed'
    );
  }

  if (!sub || sub.length > 128) {
    throw new CasSsoError(
      'UNAUTHENTICATED_SESSION',
      'Subject (uid) pada Firebase ID Token kosong atau tidak sah.',
      401,
      'auth_failed'
    );
  }

  const certs = params.publicCertsOverride || (await getGoogleSecureTokenCerts());
  const publicKeyPem = certs[header.kid];
  if (!publicKeyPem) {
    throw new CasSsoError(
      'UNAUTHENTICATED_SESSION',
      'Key ID (kid) pada Firebase ID Token tidak ditemukan pada sertifikat resmi Google.',
      401,
      'auth_failed'
    );
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();
  const signatureBytes = Buffer.from(parts[2], 'base64url');
  const isSignatureValid = verifier.verify(publicKeyPem, signatureBytes);

  if (!isSignatureValid) {
    throw new CasSsoError(
      'UNAUTHENTICATED_SESSION',
      'Tanda tangan kriptografis Firebase ID Token tidak sah (forged token).',
      401,
      'auth_failed'
    );
  }

  const firebaseBlock = (payload.firebase as Record<string, unknown>) || {};
  const signInProvider = String(firebaseBlock.sign_in_provider || 'custom');
  const uiSsoVerified =
    signInProvider === 'custom' && payload.ui_sso_verified === true;

  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : null,
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name : null,
    signInProvider,
    uiSsoVerified,
  };
}

