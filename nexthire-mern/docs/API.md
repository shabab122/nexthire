# REST API

Base path: `/api`. All JSON responses. Success lists include `pagination: { page, limit, total, pages }`. Errors include `{ message }`. Pagination accepts `page >= 1` and `limit` from 1–50. Requests are validated; invalid inputs return 400.

Cookie authentication is required for protected routes. Include credentials and an allowed browser `Origin` for writes. Do not put tokens in localStorage. Profile editing cannot change the immutable role or account email.

| Method | Route                            | Access             | Purpose                                                                  |
| ------ | -------------------------------- | ------------------ | ------------------------------------------------------------------------ |
| GET    | `/health`                        | Public             | Database-backed health status                                            |
| POST   | `/auth/register`                 | Public             | Register candidate or recruiter; create cookie session                   |
| POST   | `/auth/login`                    | Public             | Validate credentials and create session                                  |
| POST   | `/auth/logout`                   | Public             | Clear session cookie                                                     |
| GET    | `/auth/me`                       | Signed in          | Current private user profile                                             |
| PUT    | `/auth/profile`                  | Signed in          | Update allowlisted profile fields                                        |
| GET    | `/jobs/meta`                     | Public             | Category counts, active job/company totals, public people count, options |
| GET    | `/jobs`                          | Public             | Filtered, sorted, paginated open/unexpired jobs                          |
| GET    | `/jobs/:id`                      | Public             | One non-deleted job, including `isOpen`                                  |
| POST   | `/jobs`                          | Recruiter          | Publish a new job                                                        |
| PUT    | `/jobs/:id`                      | Owning recruiter   | Replace editable job fields                                              |
| DELETE | `/jobs/:id`                      | Owning recruiter   | Remove public listing while retaining history                            |
| POST   | `/jobs/:id/save`                 | Candidate          | Idempotently save an active job                                          |
| DELETE | `/jobs/:id/save`                 | Candidate          | Remove saved reference                                                   |
| GET    | `/jobs/:id/applicants`           | Owning recruiter   | Paginated applications with candidate contact details                    |
| POST   | `/applications/:jobId`           | Candidate          | Apply with cover letter and resume link                                  |
| GET    | `/applications/job/:jobId`       | Candidate          | Current user’s application for this job, or null                         |
| PATCH  | `/applications/:id/withdraw`     | Owning candidate   | Withdraw an active application                                           |
| PATCH  | `/applications/:id/status`       | Owning recruiter   | Review/shortlist/reject/hire, except withdrawn applications              |
| GET    | `/dashboard/summary`             | Signed in          | Role-specific counters                                                   |
| GET    | `/dashboard/applications`        | Candidate          | Own application history                                                  |
| GET    | `/dashboard/saved`               | Candidate          | Own saved jobs                                                           |
| GET    | `/dashboard/jobs`                | Recruiter          | Own non-deleted jobs and applicant counts                                |
| GET    | `/people`                        | Public             | Opted-in public profiles; never includes email or resume                 |
| GET    | `/people/connections`            | Signed in          | Own paginated connections/requests; optional `with=id,id` narrows people |
| POST   | `/people/:id/connect`            | Signed in          | Send a unique request to a discoverable profile                          |
| PATCH  | `/people/connections/:id/accept` | Recipient          | Accept a pending invitation                                              |
| DELETE | `/people/connections/:id`        | Either participant | Decline/cancel/remove a connection                                       |
| POST   | `/contact`                       | Public             | Validate and persist a contact message                                   |

`GET /jobs` filters: `q`, `location`, `category`, `type`, `workMode`, `experience`, `featured=true|false`, `currency`, `sort=newest|deadline|salary`, `salaryPeriod=month|year`, `page`, `limit`. Salary sorting requires currency and uses one period. Free-text inputs are bounded and escaped before use in regex filters.

Registration body:

```json
{
  "name": "Your Name",
  "email": "you@example.com",
  "password": "your-own-strong-password",
  "role": "candidate",
  "company": "",
  "discoverable": false
}
```

Recruiters require a company of at least 2 characters. Passwords require 8 characters and are capped at 72 UTF-8 bytes for bcrypt.

Application body:

```json
{
  "resumeUrl": "https://your-public-resume-link.example/resume.pdf",
  "coverLetter": "A specific introduction of at least eighty characters explaining your interest and relevant experience."
}
```

Job bodies use `title`, `company`, `location`, `category`, `type`, `workMode`, `experience`, `salaryMin`, `salaryMax`, `currency`, `salaryPeriod`, `description`, `responsibilities[]`, `requirements[]`, `benefits[]`, `skills[]`, `deadline` (YYYY-MM-DD), and `status` (open/closed). The server supplies ownership and featured status; client-supplied ownership fields are ignored.

Application statuses: `submitted`, `reviewing`, `shortlisted`, `rejected`, `hired`, `withdrawn`. One application per candidate/job is enforced in a MongoDB compound unique index. Withdrawals retain history and do not permit resubmission. Deadlines are interpreted as UTC calendar dates, inclusive of the displayed date.

HTTP statuses: 200/201 success, 400 validation, 401 unauthenticated, 403 role/ownership/origin denial, 404 missing resource, 409 duplicate/invalid state, 413 oversized JSON, 429 rate limit, 503 disconnected health status.

# v1.1 API additions and changes

All protected routes use the existing HttpOnly cookie and trusted Origin checks. Administrator accounts can only be created by the local bootstrap command or local demo seeding. Public registration does not accept the admin role.

| Method | Path                                         | Access                           | Behaviour                                                               |
| ------ | -------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------- |
| POST   | /api/auth/forgot-password                    | Public, limited                  | Generic acknowledgement; privately deliver a 15-minute reset link       |
| POST   | /api/auth/reset-password                     | Public, limited                  | Body: token, password. Atomically consume token and revoke old sessions |
| POST   | /api/auth/change-password                    | Signed-in                        | Body: currentPassword, password. Revoke all sessions                    |
| GET    | /api/companies                               | Public                           | Search/paginated public directory                                       |
| GET    | /api/companies/:slug/public                  | Public                           | Company details and approved open jobs                                  |
| GET    | /api/companies/mine                          | Recruiter                        | Company workspaces and myRole; initialise a default workspace if needed |
| POST   | /api/companies                               | Recruiter                        | Create a company owned by the current recruiter                         |
| PUT    | /api/companies/:id                           | Owner/manager                    | Edit allowlisted profile fields                                         |
| GET    | /api/companies/:id/team                      | Member                           | Team; pending invite metadata only for owner/manager                    |
| POST   | /api/companies/:id/invitations               | Owner/manager                    | email, role; create an email-bound seven-day invitation                 |
| DELETE | /api/companies/:id/invitations/:invitationId | Owner/manager                    | Revoke invitation                                                       |
| POST   | /api/companies/invitations/preview           | Public                           | Validate token and return company name/role/expiry only                 |
| POST   | /api/companies/invitations/accept            | Matching recruiter               | Atomically consume invitation and add membership                        |
| PATCH  | /api/companies/:id/members/:userId           | Owner                            | Change non-owner role                                                   |
| DELETE | /api/companies/:id/members/:userId           | Authorised manager/owner or self | Remove non-owner membership                                             |
| GET    | /api/verification                            | Recruiter                        | Own verification status and review information                          |
| POST   | /api/verification                            | Recruiter                        | website, evidence; submit/update manual review request                  |
| POST   | /api/jobs/:id/report                         | Signed-in non-admin              | reason, details; one private report per user/job                        |
| GET    | /api/jobs/:id/report                         | Signed-in                        | Only the caller's own report                                            |
| GET    | /api/admin/summary                           | Admin                            | Totals and review queues                                                |
| GET    | /api/admin/users                             | Admin                            | Search, role/status filters and pagination                              |
| PATCH  | /api/admin/users/:id/status                  | Admin                            | status: active/suspended; revokes sessions                              |
| GET    | /api/admin/recruiters                        | Admin                            | Search and verification filter                                          |
| PATCH  | /api/admin/recruiters/:id/verification       | Admin                            | status and note; approval publishes pending posts                       |
| GET    | /api/admin/jobs                              | Admin                            | Search and status/moderationStatus filters                              |
| PATCH  | /api/admin/jobs/:id                          | Admin                            | moderationStatus, moderationNote, optional featured                     |
| GET    | /api/admin/reports                           | Admin                            | Paginated reports with status filter                                    |
| PATCH  | /api/admin/reports/:id                       | Admin                            | status, note, hideJob                                                   |
| GET    | /api/admin/contacts                          | Admin                            | Search/status filters and pagination                                    |
| PATCH  | /api/admin/contacts/:id                      | Admin                            | status, optional reply; replies use configured mail transport           |
| GET    | /api/admin/audit                             | Admin                            | Search and paginated administrative activity                            |

Company profile fields: name, tagline, description, website, logoUrl, industry, size, location, foundedYear and benefits[]. A logo can be a HTTPS URL or a validated PNG/JPEG/WebP data URL with at most 60 KB decoded bytes. Other profile URLs remain HTTPS-only.

New job posts accept an optional companyId. It must be one of the caller's memberships; the server supplies the company's canonical name. Unverified authors produce pending posts; verified authors produce approved posts. Public listings/applications exclude unapproved posts. Pending/hidden/rejected details are restricted to authorised job managers/admins. Public job details also provide companyProfile and recruiterVerified; canManage is evaluated for the current authenticated user.

Company owners/managers can manage company jobs/applicants. Recruiter members can manage their own jobs while they remain members. A job cannot be moved between companies by an edit. Administrator moderation holds cannot be removed by recruiter edits.

Admin lists use items plus pagination. Other collections retain their original response keys. Search strings are bounded and escaped; pagination limits remain at most 50. Reports use reasons scam/misleading/discrimination/other and statuses open/reviewing/resolved/dismissed.

Reset and invitation tokens are submitted in POST bodies; link fragments prevent tokens entering normal HTTP URL logs. There is no public file-mail inbox or token-preview endpoint. Invitation URLs are returned only to an authorised inviter and are still restricted to the recipient's email.

# v1.2 API additions and changes

| Method  | Path                                    | Access                           | Behaviour                                                                    |
| ------- | --------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------- |
| POST    | /api/files/resume                       | Candidate                        | Multipart single file field; PDF up to 5 MB; set current CV                  |
| DELETE  | /api/files/resume                       | Candidate                        | Unlink current CV; retain submitted versions                                 |
| POST    | /api/files/avatar                       | Signed-in                        | Single PNG/JPEG/WebP, up to 3 MB and 20 million pixels; process to WebP      |
| DELETE  | /api/files/avatar                       | Signed-in                        | Remove current profile photo                                                 |
| GET     | /api/files/:id                          | Authorised viewer                | Download CV attachment or current photo after access checks                  |
| PUT     | /api/auth/candidate-profile             | Candidate                        | Replace allowlisted career detail arrays                                     |
| GET     | /api/people/:id                         | Public for discoverable profiles | Safe public profile including career data; no email/CV                       |
| GET     | /api/applications/:id/candidate-profile | Job reviewer/admin               | Candidate career/contact details plus submitted application                  |
| GET     | /api/notifications                      | Signed-in                        | Own paginated inbox; optional unread=true and group=applications/connections |
| GET     | /api/notifications/count                | Signed-in                        | Own unread count                                                             |
| GET/PUT | /api/notifications/preferences          | Signed-in                        | applicationEmails and connectionEmails booleans                              |
| PATCH   | /api/notifications/:id/read             | Recipient                        | Mark own notification read                                                   |
| POST    | /api/notifications/read-all             | Signed-in                        | Mark own unread notifications read                                           |

Application POST bodies accept coverLetter plus either resumeFileId (the current CV owned by the candidate) or the existing resumeUrl. The server stores the chosen file metadata as an application snapshot. Applying with another user's CV is rejected. Uploaded CVs are never returned by public profile endpoints.

Application status updates accept status and an optional note of at most 1,000 characters. Submitted -> reviewing/shortlisted/rejected; reviewing -> shortlisted/rejected; shortlisted -> hired/rejected. Candidates can withdraw a submitted/reviewing/shortlisted application. Terminal hired/rejected/withdrawn states cannot be changed. Responses add history and allowedStatuses. Actor population exposes names/roles, not credentials.

GET /api/jobs/:id/applicants adds q, skills (up to five comma-separated exact skills, all must match), status, sort=newest/oldest, page and limit. q searches candidate name, email or headline only within that job's applicants. Responses include allTotal and statusCounts in addition to filtered pagination/applications. Company-role checks run before filtering.

Career arrays: education (10), experience (15), projects (12), certifications (15). Dates use YYYY-MM; periods and safe HTTPS links are validated. Public fields remain allowlisted. Profile basics cannot overwrite file references, career details or notification preferences.

A missing/unauthorised file returns 404. Oversized multipart uploads return 413; invalid types/parts return 400. CV access requires ownership or a submitted application using that file and current reviewer access. Profile photos follow active/discoverable, owner, accepted-connection or hiring-reviewer rules.

# v1.3 API additions

All mutations use the existing secure session/origin checks. IDs, text, criteria, revisions and roles are validated. Lists default to bounded pagination; private resources recheck current job/team access.

| Method   | Path                               | Access                                   | Contract                                                                                               |
| -------- | ---------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| GET/POST | /api/hiring/applications/:id/notes | Current job reviewer/admin               | Author-only notes; POST text (1–3000); GET page/limit                                                  |
| PUT      | /api/hiring/notes/:id              | Author with current review access        | text, revision                                                                                         |
| DELETE   | /api/hiring/notes/:id              | Author with current review access        | Remove own note                                                                                        |
| GET      | /api/interviews                    | Candidate/current reviewer/admin         | scope=upcoming/past/all; optional application; page/limit                                              |
| POST     | /api/interviews                    | Recruiter reviewing the application      | applicationId and schedule fields                                                                      |
| GET      | /api/interviews/:id                | Invited candidate/current reviewer/admin | Interview, participants, current revision and action history                                           |
| PATCH    | /api/interviews/:id/respond        | Invited candidate                        | revision, action=accept/decline/request_reschedule; optional note/proposal                             |
| PATCH    | /api/interviews/:id/schedule       | Current recruiter reviewer               | revision and revised schedule fields; resets status to invited                                         |
| PATCH    | /api/interviews/:id/close          | Current recruiter reviewer               | revision, action=cancel/complete, note (3–1500)                                                        |
| GET/POST | /api/messaging                     | Candidate/recruiter                      | Own paginated conversations; POST applicationId creates/reuses a private reviewer thread               |
| GET      | /api/messaging/:id                 | Participant with current access          | Conversation, blocked/blockedByMe/canSend and own unread count                                         |
| GET      | /api/messaging/:id/messages        | Participant with current access          | limit (1–50), optional before message ID; oldest-to-newest page and nextBefore                         |
| POST     | /api/messaging/:id/messages        | Unblocked, available participants        | text (1–4000), clientId UUID; retries with identical content reuse the message                         |
| POST     | /api/messaging/:id/read            | Participant                              | through message ID from that conversation; advances own read cursor                                    |
| PATCH    | /api/messaging/:id/block           | Participant                              | blocked boolean; adds/removes only the caller's block                                                  |
| POST     | /api/messaging/:id/report          | Participant                              | Received messageId, reason, details (10–2000)                                                          |
| GET      | /api/messaging/reports             | Admin                                    | status=open/resolved/dismissed, page/limit; reported content and participants only                     |
| PATCH    | /api/messaging/reports/:id         | Admin                                    | status=resolved/dismissed and adminNote (5–1500); open reports only                                    |
| GET/POST | /api/discovery/saved-searches      | Candidate                                | Own searches (maximum 20); POST name, criteria, enabled                                                |
| PUT      | /api/discovery/saved-searches/:id  | Owner candidate                          | name, criteria, enabled, revision; resets the future-match cursor                                      |
| DELETE   | /api/discovery/saved-searches/:id  | Owner candidate                          | Stops future alerts; old in-app notifications remain                                                   |
| GET      | /api/discovery/recommendations     | Candidate                                | page/limit; jobs with matchedSkills/locationMatch, hasSkillSignals, personalized, basis and pagination |

A schedule contains title (3–120), startAt (ISO timestamp with Z/offset), duration (15–240 minutes), timezone (validated timezone name), mode=video/phone/in_person, location, meetingUrl and instructions (up to 1500). A video meeting requires a safe HTTPS meetingUrl; other modes require location/phone instructions. Times must be five minutes to one year ahead. A proposal contains startAt, timezone and note (5–1500). Concurrent/stale/overlapping changes return 409. Invited/accepted/reschedule_requested reserve the original interval; declined/cancelled/completed close it.

Messaging reports use harassment/scam/inappropriate/other. Administrators cannot use participant endpoints to browse arbitrary conversations. Blocked conversation history remains readable. Removed reviewers lose thread access; the candidate retains history with sending disabled for an unavailable reviewer. Read markers also mark corresponding message notifications read.

Saved criteria use the existing q, location, category, type, workMode, experience, currency, salaryPeriod, featured and sort fields. Empty strings mean no filter. Sort values are newest/deadline/salary; salary sort requires a currency. Unknown fields/operators are rejected. Names are unique per owner ignoring case. Pausing, editing and resuming use PUT with the current revision.

Notifications add interviews, messages and jobs groups. Preferences add interviewEmails, messageEmails and jobAlertEmails. PUT /api/notifications/preferences accepts any subset of the five boolean choices and retains omitted values, including compatibility with the original two-field update body. Notification context stays internal; clients still receive the existing safe notification view.

Interview and job-alert workers enqueue durable notification records, and the existing email worker rechecks state/access/preferences at delivery. See UPGRADE_v1.3.md for timing, persistence and non-transactional delivery boundaries.

# v1.4 API additions

All prior endpoints and role rules remain. New JSON endpoints use the same cookie authentication and Origin protections. Binary PDF/CSV/archive routes are called with the session cookie. The provider form routes are a narrow server-to-server exception and validate provider signature plus authoritative payment proof.

## Advanced job search

`GET /api/jobs` additionally accepts:

| Field | Values / meaning |
| --- | --- |
| `salaryMin`, `salaryMax` | Nonnegative integer amount up to 100000000, optional; require currency and use salaryPeriod; job/selected ranges must overlap |
| `skills` | Comma-separated, up to five exact case-insensitive skills, each at most 40 characters; all required |
| `postedWithin` | `1`, `3`, `7`, `14`, `30`, `90`, or empty; first publication age in days |
| `searchMode` | `keyword` (existing escaped substring behaviour) or `indexed` (MongoDB text index over title/company/skills/description/requirements) |
| `sort=relevance` | Requires a nonempty indexed keyword query; other existing sorts remain |

Saved-search create/update accepts these same fields in `criteria`. Existing saved criteria default to prior behaviour. Search indexing uses sanitized quoted terms, up to ten; punctuation-heavy queries may have different tokenisation from substring matching. Ranking is not semantic AI. Active paid promotions rank ahead only under newest-first ordering and expose `promotedUntil` for a Sponsored label; internal search scores are omitted.

## Hiring analytics

| Method | Path | Access / body |
| --- | --- | --- |
| GET | `/api/analytics` | Recruiter/admin; query `from`, `to` (ISO UTC dates, ordered range up to 365 days apart, no future end), optional company/job |
| GET | `/api/analytics/export` | Same permission scope/query; UTF-8 CSV attachment, formula-safe quoted cells |

Response includes `range`, `summary`, `stages`, `transitions`, `daily`, `jobs` and `viewNote`. Company ownership/manager permissions and own-job recruiter permissions are enforced. Job detail reads record approximate daily viewers; owner/reviewer/admin reads are excluded. Stored view keys are daily HMACs rather than raw IPs. Retention is 90 days. Application totals/current stages use received-in-range cohorts; transition totals use actual in-range history events and exclude legacy imports.

## Candidate CV and feedback

| Method | Path | Access / body |
| --- | --- | --- |
| GET | `/api/cv/draft` | Candidate; existing private draft or profile-derived unsaved data, revision -1 |
| PUT | `/api/cv/draft` | Candidate; `{revision, data}`, -1 creates, current __v updates with compare-and-set |
| GET | `/api/cv/profile-source` | Candidate; current profile transformed to CV data, no mutation |
| GET | `/api/cv/draft/pdf` | Candidate; saved draft as private PDF attachment |
| POST | `/api/cv/draft/use` | Candidate; `{revision}`; generates private GridFS PDF and selects it for future applications |
| POST | `/api/cv/reviews` | Candidate, 8/hour; `{revision, useAI, jobDescription?, language?: en|bn}` |
| GET | `/api/cv/reviews` | Candidate; latest ten own reviews |
| DELETE | `/api/cv/reviews/:id` | Candidate; remove own review only |

CV data fields: `name`, `headline`, `email`, `phone`, `location`, `website`, `summary`, `skills`, `career` (same validated education/experience/projects/certifications shape) and `template=classic|modern`. Draft content is capped at 95 KB. A stale revision returns 409. Profile/submitted application snapshots remain separate. Feedback mode is explicitly `basic` or `ollama`, with a labelled fallback reason. AI is only called on explicit request; schema-invalid/oversized/offline output falls back. Reviews expire after 90 days.

## Company billing

| Method | Path | Access / body |
| --- | --- | --- |
| GET | `/api/billing/catalog` | Recruiter; prices in integer paisa, durations, credits, mode, automaticRenewal=false |
| GET | `/api/billing/company/:id` | Company owner/manager; company orders (latest 30), unexpired/upcoming grants and company jobs |
| POST | `/api/billing/checkout` | Owner/manager, 20/hour; `{companyId, kind: promotion|subscription, jobId?, clientId: UUID, contact?}` |
| GET | `/api/billing/orders/:id` | Current company owner/manager; sanitised order |
| POST | `/api/billing/orders/:id/check` | Owner/manager; authoritative provider check, at least 10 seconds apart |
| POST | `/api/billing/orders/:id/demo` | Owner/manager, development demo only; `{outcome: success|failed|cancelled}` |
| POST | `/api/billing/redeem` | Owner/manager; `{companyId, grantId, jobId, clientId: UUID}` |
| GET | `/api/billing/admin/orders` | Admin; paginated, optional status and `review=true` |
| PATCH | `/api/billing/admin/orders/:id/review` | Admin; `{note}` 10–1000 chars, approve a paid risk-held service and audit |
| POST | `/api/billing/provider/:outcome` | Signature-authenticated form callback, outcome ipn/success/fail/cancel; server validation/query before activation |
| GET | `/api/billing/provider/:outcome` | Redirect only, tran_id query; does not activate a payment |

Provider checkout additionally requires verified account email and genuine contact `{name,email,phone,address,city,postcode,country}`. The email must equal the verified account email. Client price/currency/duration fields are rejected; the server snapshots them. An identical checkout UUID retries its existing order; conflicting reuse returns 409. Responses omit session keys, merchant ID and validation secrets. Credits use idempotent references and a company lease to prevent overspend. Demo status can never activate a real-provider order.

Order states: pending/paid/failed/cancelled/expired. Paid orders may still need `reviewRequired` or an eligibility/activation retry. Benefits are activated separately and idempotently, with fulfilment time. A confirmed paid order is not downgraded by a later cancellation/failure. No automatic debit or refund endpoint is supplied. See BILLING_AI.md for the full contract and merchant acceptance requirements.

## Recovery and monitoring

| Method | Path | Access / body |
| --- | --- | --- |
| GET | `/api/operations/status` | Admin; health/queues/key ID/latest backup/schedule/services and backupUnlocked (no secrets) |
| POST | `/api/operations/reauth` | Admin, limited; `{password}`; five-minute HttpOnly operations grant |
| PUT | `/api/operations/settings` | Admin + operations grant; `{backupIntervalHours: 0|6|12|24|168, retention: 2..30}` |
| GET | `/api/operations/backups` | Admin; paginated backup records, no server file path |
| POST | `/api/operations/backups` | Admin + grant; 202 queued, actual generation is asynchronous |
| GET | `/api/operations/backups/:id/download` | Admin + grant; encrypted .nhbackup attachment only |
| POST | `/api/operations/backups/:id/verify` | Admin + grant; authenticate/decompress/check archive; no restore |
| GET | `/api/operations/errors` | Admin; paginated `state=open|resolved` |
| PATCH | `/api/operations/errors/:id` | Admin; `{note}` 5–1000 chars, mark reviewed; recurrence reopens |

Restore is intentionally CLI-only and refuses an active/source/nonempty target. See OPERATIONS.md. Mutating HTTP requests can briefly return 503 with Retry-After: 2 during backup maintenance; reads/health remain available. Unexpected 5xx responses contain a requestId and X-Request-ID for grouped operational review without exposing raw server errors.

## Email verification (implemented last)

| Method | Path | Access / body |
| --- | --- | --- |
| GET | `/api/auth/email-verification` | Signed in; own email, verified/verifiedAt and resend availability |
| POST | `/api/auth/email-verification/resend` | Signed in, 10/hour, one-minute cooldown; mail transport sends a new private link |
| POST | `/api/auth/email-verification/confirm` | Public, 25/15 min; `{token}` exactly 64 lowercase hex characters |

Registration sends a verification email through the existing private transport. Only a SHA-256 token hash and expiry are stored, excluded from normal user JSON. Links expire in 24 hours, are atomically consumed and are invalidated by resend. The token is in the frontend fragment, removed after reading; viewing the link does not consume it. Confirmation requires an explicit POST and does not create a login cookie or change account role. Suspended accounts cannot confirm. Profile updates cannot forge ownership fields.

New accounts have verification version 1 and receive activity email only after verification; in-app activity/access remains available. Existing version-0 accounts keep their previous delivery/access while ownership is still unverified. Real SSLCOMMERZ purchases always require verified ownership. Account email remains immutable through profile editing.
