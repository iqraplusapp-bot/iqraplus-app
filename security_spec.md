# Security Specification — iqra+

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}` and its subcollections (`talimProgress`, `tadarusLogs`, `tahsinLogs`, `khatamPlans`, `tahfidzItems`, `bookmarks`, `journals`, `tasbihLogs`, `quizScores`, `qadhaLogs`, `checklists`) is readable and writable exclusively by `request.auth.uid == userId` (verified email for writes).
2. **PII Separation**: User `email` resides strictly inside `/users/{userId}` (owner-only). Public `/leaderboard/{userId}` contains only `uid`, `displayName`, `xp`, `streakDays`, `bestQuizScore`, `updatedAt` — zero email/phone/address.
3. **Immutable Ownership & Timestamps**: `ownerId` / `uid` and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
4. **Master Gate Relational Check**: All subcollection creates verify parent `/users/{userId}` exists and belongs to the caller.
5. **Terminal State Lock**: `khatamPlans` with `status == 'completed'` cannot be mutated back to active.
6. **Strict Payload Boundaries**: Every string, number, and array enforces strict min/max size bounds matching `firebase-blueprint.json`.

## 2. Dirty Dozen Attack Payloads
1. Cross-user read of `/users/victim_uid` (must fail: `PERMISSION_DENIED`).
2. Cross-user journal create at `/users/victim_uid/journals/j1` (must fail: `PERMISSION_DENIED`).
3. Shadow field injection `{ ...validJournal, isAdmin: true }` on create (must fail: `hasOnly`).
4. Owner spoofing `{ ...validBookmark, ownerId: 'other_uid' }` on create (must fail).
5. Fake timestamp `{ ...validTadarusLog, createdAt: '2020-01-01T00:00:00Z' }` (must fail: `request.time`).
6. Oversized reflection (> 2000 chars) on `JournalEntry` (must fail: `.size() <= 2000`).
7. Unverified email write attempt (`email_verified: false`) (must fail).
8. Email PII leak into `/leaderboard/{uid}` via shadow key `email` (must fail: `hasOnly`).
9. Mutating immutable `createdAt` on `JournalEntry` update (must fail).
10. Reopening a terminal `khatamPlan` (`status: 'completed'` -> `'active'`) (must fail).
11. Poisoned doc ID containing spaces/symbols/1KB junk (`isValidId` fails).
12. Unbounded array > 40 elements in `checklists/{id}.checkedIds` (must fail).
