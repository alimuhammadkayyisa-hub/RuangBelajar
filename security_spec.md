# Phase 0: Payload-First Security TDD (`security_spec.md`)

## 1. Data Invariants
1. **PII Isolation Invariant (`users/{userId}`)**: A user profile contains PII (`email`) and may only be read or written by the authenticated owner (`request.auth.uid == userId`) with a verified email (`request.auth.token.email_verified == true`).
2. **Host Integrity Invariant (`sessions/{sessionId}`)**: A `StudySession` can only be created with `hostId == request.auth.uid`, valid duration (`durasiMenit >= 30 && durasiMenit <= 480`), valid capacity (`kapasitasMax >= 2 && kapasitasMax <= 20`), and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
3. **Terminal State Lock Invariant (`sessions/{sessionId}`)**: Once a session reaches `status == 'selesai'` or `status == 'dibatalkan'`, no further updates are permitted.
4. **Master Gate Subcollection Invariant (`sessions/{sessionId}/goals/{goalId}`)**: A `SessionGoal` cannot be created unless the parent `/sessions/{sessionId}` document exists and its `status == 'aktif'`.
5. **Query Enforcer Invariant (`allow list`)**: No collection permits blanket `allow list: if isSignedIn();`. List queries must restrict `resource.data` (e.g., `resource.data.userId == request.auth.uid` or `resource.data.status == 'aktif'`).

## 2. The "Dirty Dozen" Payloads (Must Return `PERMISSION_DENIED`)
1. **Payload 1 (Identity Spoofing on User Profile)**: Authenticated as `uid_A`, writing `/users/uid_B` or setting `uid: 'uid_B'`.
2. **Payload 2 (Unverified Email Write)**: Writing `/users/uid_A` when `request.auth.token.email_verified == false`.
3. **Payload 3 (PII Blanket Read)**: Authenticated as `uid_B`, attempting `get` or `list` on `/users/uid_A`.
4. **Payload 4 (Shadow Field Injection on Create)**: Creating `/sessions/sess_1` with an extra field `"isVerifiedHost": true` not in `hasOnly(...)`.
5. **Payload 5 (Host Spoofing on Session Create)**: Creating `/sessions/sess_1` with `hostId: "someone_else"`.
6. **Payload 6 (Duration Under Minimum 30m)**: Creating `/sessions/sess_1` with `durasiMenit: 15`.
7. **Payload 7 (Temporal Integrity Violation)**: Creating `/sessions/sess_1` with a forged client timestamp `createdAt != request.time`.
8. **Payload 8 (Terminal State Mutation)**: Updating `/sessions/sess_1` when `existing().status == 'dibatalkan'`.
9. **Payload 9 (Immortal Field Mutation)**: Updating `/sessions/sess_1` by changing `hostId` or `createdAt`.
10. **Payload 10 (Orphaned Subcollection Write)**: Creating `/sessions/non_existent/goals/goal_1` where parent `/sessions/non_existent` does not exist.
11. **Payload 11 (Resource Poisoning / Oversized String)**: Creating `/sessions/sess_1` with `deskripsi` of 2,000 characters (`> 500` max).
12. **Payload 12 (Unauthorized List Scrape on Favorites/Logs)**: Listing `/favorites` or `/study_logs` where `resource.data.userId != request.auth.uid`.
