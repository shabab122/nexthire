# NextHire v1.1.0 — Account, Administration and Company Upgrade

Based on the user's supplied `nexthire-mern.zip` (v1.0.0). The original MERN stack and candidate/application/networking flows are retained.

## Delivered scope

1. Forgot/reset/change password with a configurable SMTP transport, local private mail inbox, hashed one-use tokens, expiry, request cooldown/rate limits and revocation of old sessions.
2. Role-protected admin dashboard for account access, jobs, featured jobs, verification, reports, support and administrative activity.
3. Manual recruiter verification requests/review, badges, pending-job moderation and private job reports with resolution notes.
4. Company profiles/directory, compact logo upload, multiple workspaces and company hiring teams with email-bound invitations and enforced team roles.
5. Responsive admin, company, team and account screens; improved typography, cards and navigation across the app.

Email verification is explicitly deferred to the next release.

## Upgrade safely

- Preserve your private server/.env and existing database. Merge APP_URL, MAIL_MODE and SMTP settings from server/.env.example.
- Run npm ci and npm run setup. Setup preserves an existing .env.
- Startup only adds company associations for older jobs. It does not delete or replace existing accounts, jobs or applications.
- Old open posts remain public. New posts from unverified recruiters enter the moderation queue. Admin-hidden posts cannot be restored by editing them as a recruiter.
- Create your private administrator with npm run admin:create. Public sign-up cannot create administrators.
- Demo seeding is optional, local-only and non-destructive; it now includes an administrator and company profiles.
- Configure real SMTP before public use. Local file delivery is for testing and is not email delivery to a recipient.

## Data changes

New collections: companies, jobreports and auditlogs. Users add account status, sessionVersion, reset token metadata and recruiter verification metadata. Jobs add companyId, moderationStatus and moderationNote. Contacts add status and reply metadata.

Session versions default to zero, so pre-upgrade cookies continue until expiry or explicit invalidation. Changing/resetting passwords and account suspension increment the version. Recruiter verification and team membership are evaluated from server-side records.

## Security references

- OWASP Forgot Password Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html
- Nodemailer SMTP transport: https://nodemailer.com/smtp

The implementation uses random 32-byte tokens with SHA-256 hashes in account/invitation records, expiry checks, single-write reset consumption, generic reset-request responses, Origin validation and mandatory SMTP TLS. These controls are not a claim of a complete production security audit.
