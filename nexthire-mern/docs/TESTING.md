# Testing NextHire v1.4.0

Run from the project root:

1. npm ci
2. npm run check
3. npm test
4. npm run build

The integration suites start isolated real MongoDB 7.0.24 processes. They never use the normal development database. The first run requires a MongoDB binary download. Test email delivery uses an isolated in-memory transport without external recipients.

## Automated coverage

The original 24 tests cover account registration/login/logout, job ownership and CRUD, search/filter/pagination, application submission/status/withdrawal, saved jobs, public privacy, connections, contact persistence, origin checks, concurrent duplicate applications and non-destructive demo seeding.

New tests cover:

- Administrator registration prevention, role protection and admin suspension protection.
- Generic recovery responses and private hashed reset tokens.
- Expired/malformed/replayed reset links and simultaneous token use.
- Password changes requiring the current password and revoking other devices.
- Company membership boundaries and safe logo validation.
- Pending posts from unverified recruiters, verification requests and admin approval.
- Forged company membership rejection.
- Email-bound, single-use, expired and revoked team invitations.
- Manager versus recruiter permissions and loss of access after removal.
- Private and unique job reports, resolution and hiding.
- Featured-job moderation and persistence of admin hides after recruiter edits.
- Support reply transport/persistence and account suspension/restoration.
- Non-destructive legacy company migration and administrative activity records.

## Manual review

Check public company directory and profiles, recruiter workspace editing, logo upload, invitations and acceptance, verification submission and feedback, admin filters/review dialogs, job reports, local reset email links, account security, keyboard modal behaviour and mobile widths. The delivery verification records the checks actually run; this checklist alone does not prove completion.

For production SMTP, send to a controlled mailbox using your actual provider and confirm delivery, link origin and spam handling. Automated local transports cannot establish deliverability.

## v1.2 automated coverage

The v1.1 suite remains and a new real-MongoDB suite covers GridFS uploads/downloads, fake/oversized files, private CV permissions, submitted CV version retention, photo processing/discovery, career validation and field protection, safe public profiles, authorised applicant profiles, status transition history/terminal states/concurrency, legacy history import, combined applicant search/filter/pagination, notification recipients/read privacy/preferences, persisted email delivery/retry/claims, and loss of file/profile access after team removal.

Browser review uses isolated fictional data and test-session setup outside the shipped source. It exercises the actual built client and API. See VERIFICATION.md for observed checks and limits.

## v1.3 automated coverage

The prior 69 tests remain. The new suite adds 42 real-MongoDB cases: author-only note privacy/revisions/removal, board counts and transition compatibility, interview validation/access/overlap/concurrent invitations, acceptance and stale responses, time requests/re-invitations, cancellation/decline/completion, reminder idempotence and stale delivery suppression, backward-compatible preferences, application-scoped conversation permissions/idempotence, plain-text messaging and retry references, unread/read isolation and equal-time cursors, history pagination, both-party blocks, private message reports/admin decisions/audit, saved-search validation/privacy/quota races/cursors/deduplication, pause/resume/visibility/deletion, first-publication migration, skill/project recommendations and empty/fallback/pagination cases, final-stage cancellation recovery, candidate withdrawal and revoked team access.

The browser review uses fictional local test accounts. Manual checks should cover a saved private note, invitation and response, received/sent message, report review, current-filter saved search, recommendation reasons, and the new screens at narrow widths. See VERIFICATION.md for the actual delivery checks.


## v1.4 automated coverage

The existing 111 cases remain. The password-reset fixture now specifically selects reset mail because registration also sends a verification message. Its recovery/hash/replay/session-revocation assertions remain.

The v1.4 suite adds tests for currency/period salary overlap, invalid ranges, exact multi-skill escaping, first-publication windows, real Mongo text indexes/search, saved advanced alerts, preserved substring search, daily-view deduplication/privacy/exclusions, owner/manager/member report boundaries, cohort versus real transitions, UTC validation and formula-safe CSV.

It exercises private/versioned CV drafts, public-profile isolation, actual Bengali-font PDF generation, pagination, career validation, private GridFS exports and submitted CV snapshot preservation. AI contract tests inspect consent payload/redacted top-level contact fields, strict structured output, offline/oversized/malformed fallback and disabled-mode behaviour. They do not run a model.

Billing tests cover server-only prices, company boundaries, deadline/approval eligibility, checkout/activation/credit idempotence, simultaneous credit use, upcoming renewals, crash-repair projections, verified-provider gating, exact form/callback contracts, signature tampering, exact paisa/currency/transaction/risk validation, admin holds, transaction queries, redirect-only return and duplicate signed IPN. Provider network calls use explicit local contract responses; no merchant or money is used.

Recovery tests create real encrypted archives, enforce permissions/reauthentication, configure bounded schedules, drain/deny concurrent writers, preserve reads, authenticate/tamper-check files before restore, reject occupied/current/reserved targets, and actually restore BSON/GridFS/text/TTL/unique indexes into a separate empty test database. Retention and private temporary-file cleanup are checked. Monitoring verifies grouping/reopen/review permissions and omission of raw secret paths/body/query/error messages. Setup fills a blank backup key once and preserves the valid recovery key.

Email tests cover private hashes, cooldown, resend replacement, expiration, atomic replay/concurrent consumption, no implicit sign-in/role change, new-account in-app/email gating, legacy delivery, mail-failure cleanup and protected ownership fields.

## v1.4 manual acceptance

Use a separate fictional/local database and test sessions. Inspect the real built client/API for CV save/review, advanced filter submission, report scope/CSV, simulated payment/credit activation, backup creation/verification and verification status/resend. Review new pages at 390 CSS px, including horizontal scrolling confined to charts/tables. The actual performed checks and limitations are recorded in VERIFICATION.md.

Real SMTP, SSLCOMMERZ sandbox/live and real Ollama model quality require your own configured service acceptance. Contract tests do not establish provider availability, deliverability, tax compliance, refunds, real payment settlement or model factual accuracy. No load/penetration/full screen-reader audit is claimed.
