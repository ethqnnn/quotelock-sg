# Phase 9: stop people farming the 10 free jobs

> **Built on 20 December 2026** as migration 0010 (not 0005), with these decisions: a UEN is held only once it has
> passed the ACRA lookup (an unverified one blocks nobody); phone numbers are held as soon as they are saved, and
> support handles disputes; the Gmail-variant message appears only after a sign-up, on /account-exists; the
> /admin tool and the IP flags wait until after launch (scripts/identity-support.ts covers support). Release
> steps and SQL checks: docs/LAUNCH-READINESS.md.

## Problem (verified in the code)
free_jobs_used is a counter on each profile. Nothing links it to a business identity. Today a contractor can: sign up again with another email and get a fresh 10; delete the account and sign up again for a fresh 10; use a UEN PayNow on one account and a director's mobile PayNow on another to get 20; change their PayNow on the same account. Goal: make farming not worth the effort. Perfect prevention is impossible, so aim for "genuinely annoying", never "blocks honest customers".

## Design
1. Identity ledger (new table, migration 0005, explain it before writing):
   - Rows keyed by a keyed hash (HMAC-SHA256 with a server-only secret, new env var IDENTITY_HASH_SECRET, tell me to add it) of a normalised identifier. Never store raw values here.
   - Identifier kinds: PayNow proxy (mobile or UEN), business UEN, business WhatsApp number, normalised sign-up email.
   - Columns: identity_hash (unique), kind, free_jobs_used (max seen), first_seen_at, last_seen_at, active_profile_id (nullable). No other personal data.
   - The ledger survives account deletion (anti-abuse). Update the Privacy page: say that irreversible hashed identifiers are kept after deletion solely to prevent abuse of the free allowance.
   - RLS: no access for anon or authenticated roles at all. Only server code with the service role touches it.
2. Normalisation: lowercase emails, strip dots and +tags for Gmail and Googlemail, trim spaces; Singapore mobile as E.164; UEN uppercased with spaces removed. Block well-known disposable email domains at sign-up with a friendly message.
3. One business, one account: when a PayNow proxy, UEN or WhatsApp number is saved (first Send, or later in Settings) and its hash already belongs to a DIFFERENT active account, reject with a kind message: "This PayNow number or UEN is already used by another SlotLock account. Please sign in with that email, or contact support@slotlocksg.com." Never reveal which email or account owns it.
4. Merged allowance: an account's effective free_jobs_used is the highest count recorded across all its identifiers and its own counter. When identifiers are added or changed, merge upward (never down). So a deleted-and-recreated account, an account that changes its PayNow, or a second account that shares any one identifier cannot reset the count. Enforce this in the database (extend the existing FREE_LIMIT_REACHED trigger/function) so it cannot be bypassed from the client.
5. Keep paid customers unaffected: the ledger only limits free jobs. Duplicate-business blocking still applies.
6. Admin exemptions and support: ADMIN_EMAIL bypasses the duplicate checks so I can test repeatedly. Add an admin-only tool on /admin to look up a business by PayNow, UEN or WhatsApp and unlink or reset an identifier, with an audit log, for legitimate cases (a contractor who changed email, a staff member joining).
7. Sign-up friction: rate limit login-link requests and first-account creation per IP and per hour (reuse the Postgres rate limiter). Flag but do not auto-block multiple accounts from one IP in 24 hours (shared WiFi exists); show flags in the admin Health card.
8. Counting rule check: confirm exactly when a free job is consumed (on send, not on draft) and that deleting a quote cannot refund the free job count.

## Known limits (state these honestly in the final report)
- Someone with a different email, different PayNow, different WhatsApp number and different UEN is a different business to us, and cannot be detected. That takes real effort; accept it.
- Two staff at one company wanting separate logins is not supported yet. Note it as a future team-seats feature.

## Tests (must pass)
- Account B cannot save a PayNow or UEN that account A holds (all kinds), with a message that leaks nothing.
- Deleting and recreating an account inherits the used count.
- Changing PayNow on one account does not reset it.
- A second account sharing only the WhatsApp number inherits the higher count.
- Gmail dot and plus variants normalise to one identity; disposable domains are rejected.
- ledger is unreadable by anon and authenticated roles.
- ADMIN_EMAIL bypass works; paid accounts are unaffected.
- Existing tests, lint, typecheck and build stay green.
