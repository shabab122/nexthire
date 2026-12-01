# Testing NextHire v1.1.0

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
