# Delivery verification — NextHire v1.4.0

Verified on 3 December 2026 (Asia/Dhaka), using Node.js 24.22.3 and npm 11.19.1. Work began with the supplied v1.3 ZIP. Source SHA-256: `0e4ed534a4925d86bd571e9d97bde380472f9d27d8354557304f34fbb22e87e7`. Original project paths and technology stack are retained. The earlier delivery record is preserved as VERIFICATION_v1.3.md.

| Check | Observed result |
| --- | --- |
| Server/test/utility syntax | 83 files checked; passed |
| Automated tests | 172 passed; 0 failed; 0 skipped, using isolated real MongoDB 7.0.24 |
| Prior regression coverage | 111 earlier cases retained and passed; reset-mail fixture explicitly selects the reset message now that registration also sends verification mail |
| Added v1.4 coverage | 61 cases passed, including permissions, concurrency, real backup/restore and provider/model contracts |
| React production build | Passed, 1788 modules transformed; new CV/report/operations/billing pages split into separate chunks; main JS about 422 KB / 120 KB gzip |
| Production dependency audit | npm audit --omit=dev reported zero vulnerabilities at this check |
| Advanced search in browser | BDT/month minimum 50000 + exact React returned the two matching fictional jobs and retained the URL/filter values |
| CV builder in browser | Edited skills, saved a private draft, enabled PDF actions and generated an explicitly labelled Basic checklist through the real API |
| Bilingual CV visual review | Generated/rendered a real English/Bengali PDF with bundled Noto fonts; corrected an extra footer page and verified a concise CV has one page with footer 1 / 1; long-CV pagination tested |
| Recruiter reports in browser | Job/application counters, daily chart, cohort stages, scope selector and export link rendered from the real API |
| Billing in browser | Development-only simulated subscription checkout completed; order showed paid and an active 30-day pass with three promotion credits; no actual money/provider used |
| Admin recovery in browser | Created an encrypted backup, observed creating → ready, verified the archive and displayed its verification timestamp |
| Verification UI in browser | Existing fictional account showed unverified status; Send verification email wrote to private local transport and enabled the 60-second resend cooldown |
| Responsive checks | CV builder, reports, billing, operations, email settings and job search reviewed in a 390 CSS-px iframe; body client/scroll widths both 375 px after scrollbar. Tables/chart scroll inside their own containers |
| Real restore test | Authenticated archive restored into a separate empty test database; BSON types, private GridFS bytes, text/TTL/unique indexes and unchanged source data checked |
| Archive exclusions | No real environment file, recovery key, merchant secret, runtime database, private mail, generated backup, QA session helper, node_modules or compiled dist is included |

The suites cover advanced salary/skill/date/indexed filters and saved alerts, daily-view privacy/deduplication, hiring scopes/cohort-versus-event totals/CSV injection defence, private revisioned CV drafts, bilingual PDF and snapshot isolation, consented local-AI request shaping and validated fallback, server-priced/idempotent billing, credit overspend prevention, queued manual renewals, interrupted activation repair, provider signature/amount/currency/transaction/risk boundaries, narrow callback behaviour, admin reauthentication, real authenticated encryption/restore/index reconstruction, barrier draining and retention, error redaction/reopening, setup key preservation and single-use verification/replay/concurrency/email-delivery compatibility.

Browser review used the actual compiled React client, Express API and temporary real MongoDB, populated only with fictional demo data. A separate local QA harness supplied fictional test sessions, a temporary operations grant and a narrow iframe. The harness, test database, runtime archives and private local mail are outside the shipped source. Browser-owned extension metadata errors were observed; no application failure was inferred from those extension messages.

## What was not established by these checks

- No live hosting/deployment or production database change was performed.
- SSLCOMMERZ HTTP calls were exercised against explicit contract doubles, not actual merchant sandbox/live credentials. The browser used only local payment simulation. Real checkout, IPN reachability, settlement, refunds/chargebacks and merchant approval require your own acceptance work.
- Local Ollama request/response validation, payload boundaries and fallback were tested with controlled responses. No installed local model was run; model quality, Bangla fluency, hardware performance and resource use need your own configured server tests.
- Email used isolated in-memory/private file transports. No message was sent to an external recipient and real SMTP deliverability was not tested.
- Scheduled backups require a continuously running API and persistent disk; the schedule validation and backup engine were tested, not a multi-day uptime guarantee. External writers and native TTL deletions do not join the application write barrier.
- This is not a full screen-reader/accessibility, penetration, load, disaster-recovery infrastructure or distributed-system audit. The dependency audit is a point-in-time registry result.

See UPGRADE_v1.4.md, OPERATIONS.md and BILLING_AI.md for exact service/configuration and recovery boundaries.
