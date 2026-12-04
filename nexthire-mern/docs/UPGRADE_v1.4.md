# Upgrade v1.3 → v1.4.0

This package is an additive update to the supplied `nexthire-mern-v1.3.zip`. Original input SHA-256: `0e4ed534a4925d86bd571e9d97bde380472f9d27d8354557304f34fbb22e87e7`. The React/Vite/Zustand frontend, Express/Mongoose backend and standalone MongoDB architecture are retained. All original source/documentation paths are retained; earlier release notes remain historical.

## Keep your data and configuration

1. Keep a recoverable copy of your current database and private `server/.env` before changing a running installation. The old version has no v1.4 archive utility; use your existing database backup process for that first copy.
2. Extract this version into a separate directory. Copy your existing private `server/.env` there. Do not copy `node_modules`, generated `client/dist`, QA fixtures or old local development mail into the release folder.
3. From the new `nexthire-mern` directory, run each command separately:

```bash
npm ci
```

Installs the exact locked dependencies, including PDFKit and its font support.

```bash
npm run setup
```

Preserves existing settings and valid recovery keys. Adds a random backup key if missing/blank/template. Save the key securely with your recovery records. Generating a new key does not recover archives encrypted with a different key.

```bash
npm run check
```

Checks server, test and utility JavaScript syntax.

```bash
npm test
```

Runs the isolated real-MongoDB integration suites; the first run may download MongoDB 7.0.24. Your application database is not used.

```bash
npm run build
```

Builds the frontend. Then start your existing development or production process using the new directory and the same database URI. Avoid running two API versions against one database during an upgrade/backup.

No database reset, drop, reseed, collection rewrite or new role assignment is required. Production startup retains the earlier idempotent company, application-history and first-publication migrations. New model indexes are created before serving requests. On a large jobs collection, schedule the initial text/compound-index build during a maintenance window.

## Environment changes

New options are listed in `server/.env.example`.

| Setting | Local default / use |
| --- | --- |
| `BILLING_MODE` | `demo` in development, `off` when absent in production; production explicitly refuses `demo` |
| `PUBLIC_API_URL` | Exact public API origin; HTTPS is mandatory for SSLCOMMERZ |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD` | Your own merchant sandbox/live credentials, stored only on the server |
| `PROMOTION_PRICE_BDT`, `SUBSCRIPTION_PRICE_BDT` | Local examples 499/999; explicit whole-BDT prices from 10–500000 required for provider checkout |
| `OLLAMA_ENABLED` | `true`; a review calls it only after candidate opt-in |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_MS` | `http://127.0.0.1:11434`, `qwen2.5:1.5b`, 45000 ms |
| `BACKUP_ENCRYPTION_KEY` | Random base64 32-byte key generated once by setup |
| `BACKUP_DIR` | `.backups`, relative to `server/`; use a persistent private disk in production |
| `BACKUP_MAX_BYTES` | 1 GiB uncompressed export/restore cap; configurable 1 MiB–10 GiB |

For an existing `.env`, absent billing configuration selects local demo in development and disables paid purchases in production. Copy only the settings you actually need. The example file sets `BILLING_MODE=demo`: change it to `off` or a configured provider mode before production. Existing SMTP settings are reused. No credentials are included in the ZIP.

## Compatibility and deliberate boundaries

- Old search URLs and saved searches retain substring matching and existing defaults. New salary ranges use matching currency/period and range overlap; there is no exchange-rate conversion. Exact skill filters require all selected skills. Indexed search uses MongoDB text indexing, not a new external service.
- Reports show only jobs the recruiter can review. Company owners/managers see company jobs; recruiter members see their own. Admin can inspect all jobs. UTC cohort totals and actual recorded transition counts are different measures. Legacy states do not produce invented hires.
- CV drafts are private and separate from the public career profile. Save before PDF/review/use. Choosing a generated PDF updates the candidate's current resume for future applications; previously submitted snapshots are retained. Fonts and their redistribution licence are included.
- Local Ollama output is validated against a strict schema. Failure/offline/oversized output yields a labelled non-AI checklist. Model feedback is untrusted writing advice for the candidate to inspect. No automatic candidate ranking or hiring decision is added.
- Billing is optional and adds no job-posting/application restrictions. Payments grant a 7-day labelled job promotion or a manually renewed 30-day company pass with three promotion credits. Future renewals queue after the current pass; unused credits expire with their pass. A redeemed promotion runs its full seven days if the deadline permits. No automatic recurring card charge, refund API, tax invoice engine or proration is included.
- Price, duration, currency and merchant mode are snapshotted in each server-created order. Activation requires a server-validated payment. Risk level 1 stays on hold until admin review. Duplicate callbacks/credit references do not grant a benefit twice. Durable activation repair retries interrupted projections; temporarily ineligible paid jobs show activation pending. Refunds/disputes need merchant support handling.
- The backup service coordinates HTTP mutations and built-in workers with a database write barrier. Reads stay available, writes briefly return 503/Retry-After. Native TTL deletions, external scripts, database operators and older API versions do not participate. This is an application-consistent logical archive, not replica-set/oplog point-in-time recovery.
- Restore authenticates the complete encrypted archive and verifies counts before insertion. It only accepts a different empty database. It never overwrites/drops the active/source database. A later database/index failure can leave a partial new target for an operator to inspect. Archive verification alone is not a replacement for a full recovery drill.
- New accounts are not email-verified by default. Their in-app tools keep working; activity emails start after verification. Legacy version-0 accounts retain existing delivery without falsely marking ownership verified. Real provider checkout always requires verified ownership. Resend invalidates the old link; confirmation does not sign a user in.

See `OPERATIONS.md`, `BILLING_AI.md`, `API.md`, `TESTING.md` and `VERIFICATION.md` for details. Every earlier roadmap feature remains in the regression suites.
