# Security Summary

**Reviewed Files**: 9 (`server.ts`, `src/utils/casSsoUi.ts`, `src/lib/firebase.ts`, `src/data/allowedEmails.ts`, `src/utils/studyLogic.ts`, `src/App.tsx`, `python_backend/engine.py`, `firestore.rules`, `.env.example`)
**Issues Resolved**: 5

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unverified Email Login Helpers | `src/lib/firebase.ts` & `server.ts` | 454 / 550 | Legacy helper `signInWithDirectUiEmail` accepted an unverified `@ui.ac.id` string as identity proof without cryptographic verification. | High | Fixed | Removed `signInWithDirectUiEmail` and `signInWithGoogleUiDomain` from `src/lib/firebase.ts`, and configured `POST /api/auth/google-ui-login` to return HTTP 403 (`UNVERIFIED_FRONTEND_IDENTITY_REJECTED`). |
| Manual Service Account Key Dependency | `src/utils/casSsoUi.ts` & `.env.example` | 1523 | `mintFirebaseCustomToken` relied on `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` environment variables, which cannot be provisioned on Google-hosted AI Studio Starter Tier projects. | Medium | Fixed | Removed `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` from `.env.example` and `process.env` lookups; added transparent Starter Tier IAM status reporting (`BLOCKED_BY_STARTER_TIER_IAM_SIGNBLOB`) without faking custom tokens. |
| Unmounted CAS SSO & Token Verification Routes | `server.ts` | 894 | The hardened CAS SSO callback (`/auth/ui/callback`), one-time handoff exchange (`/auth/ui/exchange`), and zero-IAM Firebase ID Token verification (`/auth/google/verify-token`) handlers in `src/utils/casSsoUi.ts` were not mounted in `server.ts`. | High | Fixed | Mounted `/auth/ui/login`, `/auth/ui/callback`, `/auth/ui/exchange`, `/auth/google/verify-token`, `/auth/session`, and `/auth/logout` with server-to-server `/serviceValidate`, browser-binding nonces, and session revocation. |
| Unsafe Online Meeting URL Scheme | `src/utils/studyLogic.ts` & `server.ts` | 599 | Online study session links (`lokasi` when `mode === 'online'`) could accept non-HTTP(S) schemes such as `javascript:` or `data:`. | High | Fixed | Enforced `sanitizeOnlineMeetingUrl()` at both the server ingestion boundary (`POST /api/sessions`) and client rendering boundary (`src/App.tsx`). |
| Session Cancellation Host Ownership | `server.ts` | 791 | `DELETE /api/sessions/:id` needed strict verification that the caller matches `target.hostId`. | High | Fixed | Enforced `requesterId === target.hostId` check on `DELETE /api/sessions/:id` (and in SQLite `cancel_session_in_sqlite`), returning HTTP 403 for non-host callers. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Zero-IAM Firebase ID Token Verification | `src/utils/casSsoUi.ts` | Verifies Firebase ID Tokens (`RS256` JWTs) against Google's official public X.509 certificates (`securetoken@system.gserviceaccount.com`) and `projectId: "powerful-result-wcf5x"` without requiring service account private keys or Cloud IAM roles. |
| CAS Server-to-Server Ticket Validation | `src/utils/casSsoUi.ts` & `server.ts` | Validates Apereo CAS `ST-*` tickets exclusively on the backend against `UI_SSO_CAS_BASE_URL/serviceValidate`, blocks ticket replay via SHA-256 digests, and blocks XML DTD/XXE payloads. |
| Partitioned HttpOnly Session Cookies & CSRF | `server.ts` & `src/utils/casSsoUi.ts` | Emits `HttpOnly; Secure; SameSite=None; Partitioned` cookies for iframe compatibility, enforces 60-second single-use handoff codes, and revokes server sessions on `/auth/logout`. |
| Parameterized SQLite & Hardened Firestore Rules | `python_backend/engine.py` & `firestore.rules` | Uses `?` parameterized SQL queries in Python SQLite (`ruangbareng.db`) and enforces `@ui.ac.id` verification, document ownership, and field whitelisting in `firestore.rules`. |

## PoC Verification

### 1. CAS Service Ticket Replay & XXE Injection Blocked
#### Summary
| Field | Value |
|---|---|
| Issue Type | Authentication Replay & XML External Entity (XXE) Injection |
| Impact | High |
| Affected File | `src/utils/casSsoUi.ts:341` & `src/utils/casSsoUi.ts:508` |
| Test Scenario | Replaying consumed ticket `ST-987654-valid` or submitting `<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>` to `parseCasServiceResponseXml` |

#### How It Was Fixed
`CasTransactionManager.verifyAndConsumeCallback` hashes every service ticket with SHA-256 and records it in `consumedTicketHashes` before outbound validation, while `parseCasServiceResponseXml` rejects any XML payload containing `<!DOCTYPE`, `<!ENTITY`, `SYSTEM`, `PUBLIC`, or `<![CDATA[`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Callback request arrives at `GET /auth/ui/callback` (`server.ts:942`) | Extracts `ticket`, `tx`, and `rb_cas_nonce` cookie |
| 2 | Reaches `verifyAndConsumeCallback` (`src/utils/casSsoUi.ts:375`) | Checks SHA-256 digest against `consumedTicketHashes` and verifies browser nonce binding |
| 3 | XML response reaches `parseCasServiceResponseXml` (`src/utils/casSsoUi.ts:528`) | Rejects DTD/XXE declarations with `XXE_OR_DTD_FORBIDDEN` (HTTP 502) |
| 4 | Final result | **Handled Safely** |

#### Conclusion
**Fix Verified** - Replayed CAS service tickets, cross-browser login CSRF attempts, and DTD/XXE XML payloads are deterministically rejected before any session or handoff code is issued.

### 2. Forged or Wrong-Project Firebase ID Token Rejected (Zero-IAM Verification)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Forged JWT / Cross-Project Token Substitution |
| Impact | High |
| Affected File | `src/utils/casSsoUi.ts:1656` & `server.ts:1019` |
| Test Scenario | Submitting a JWT signed by an untrusted RSA key or targeting an audience other than `powerful-result-wcf5x` to `POST /auth/google/verify-token` |

#### How It Was Fixed
`verifyFirebaseIdTokenServerSide` validates the JWT `alg === 'RS256'`, `kid`, `exp`, `iat`, `aud === 'powerful-result-wcf5x'`, `iss === 'https://securetoken.google.com/powerful-result-wcf5x'`, and verifies the RSA-SHA256 cryptographic signature against Google's SecureToken X.509 public certificate for `header.kid`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Token arrives at `POST /auth/google/verify-token` (`server.ts:1019`) | Passed to `verifyFirebaseIdTokenServerSide` |
| 2 | Reaches audience, issuer, and RSA signature check (`src/utils/casSsoUi.ts:1721-1765`) | Verifies `aud`, `iss`, and RSA-SHA256 signature against Google public cert |
| 3 | Final result | **Handled Safely (HTTP 401 on mismatch)** |

#### Conclusion
**Fix Verified** - Server-side Firebase ID Token verification operates with full cryptographic integrity on Google Cloud Starter Tier without requiring `FIREBASE_PRIVATE_KEY` or IAM permissions.
