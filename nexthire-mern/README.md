# NextHire — Careers, Companies & Hiring Teams

Version 1.2.0 · React, Zustand, Node.js, Express and MongoDB

NextHire connects candidates with jobs and professional contacts, and gives recruiters a company workspace for hiring. This release extends the supplied v1.1 ZIP in place. Email verification remains deferred.

## What is included

All v1.1 account, admin, company, team, recruiter verification, job moderation, application, saved-job, contact and networking features remain available.

This release completes the next five planned items:

| Item | Feature                              | Behaviour                                                                                                           |
| ---- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 6    | CV and profile photo uploads         | Private PDF CVs, processed profile photos, authenticated downloads and application-specific CV snapshots            |
| 7    | Detailed candidate profiles          | Education, work experience, projects and certifications; public opt-in profiles and authorised applicant review     |
| 8    | Application history and rules        | Timestamped transitions, actor names, optional candidate messages, terminal states and concurrent-update protection |
| 9    | Notification centre and email alerts | Application/connection activity, unread counts, read controls, email preferences and a durable delivery queue       |
| 10   | Applicant search and filtering       | Search name/headline/email, match skills, filter stage, sort and paginate within an authorised job                  |

New screens match the existing green NextHire interface and responsive dashboard layout. Email verification is not included.

## Requirements

Use Node.js 24 LTS (minimum 22.12), npm 10+, and persistent MongoDB or the temporary demo mode. Run commands one at a time from the extracted `nexthire-mern` folder.

## Quick local demo

```bash
npm ci
```

Installs the exact locked packages.

```bash
npm run setup
```

Creates `server/.env` with a private random JWT secret; existing settings are preserved.

```bash
npm run dev:demo
```

Starts the frontend and API with a real temporary MongoDB and fictional demo data. The first run downloads a MongoDB binary. Open http://localhost:5173. Stop with Ctrl+C. Demo changes are lost when the process stops.

| Role      | Email                 | Password      |
| --------- | --------------------- | ------------- |
| Candidate | candidate@example.com | Candidate123! |
| Recruiter | recruiter@example.com | Recruiter123! |
| Admin     | admin@example.com     | Admin123!     |

Demo credentials are for local practice only. Never seed a publicly accessible production database.

## Persistent local development

After `npm ci` and `npm run setup`, start your own MongoDB, use Atlas, or start the provided local Docker database:

```bash
docker compose up -d --wait
```

Configure `MONGODB_URI` in `server/.env` if needed. Optionally add fictional local demo data:

```bash
npm run seed
```

Seeding preserves existing records and is disabled in production. Then start both applications:

```bash
npm run dev
```

Open http://localhost:5173. Use the same hostname consistently for cookie sessions. `docker compose stop` stops the database while retaining its named volume.

## A private administrator account

For your own empty database, create a private admin instead of seeding demo accounts:

```bash
npm run admin:create
```

Enter name, email and a hidden password in the terminal. This command creates a new admin and refuses to change/promote an existing account. For a noninteractive deployment, temporarily configure `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the server environment, run the same command, then remove the bootstrap password setting. Public registration accepts only candidate and recruiter roles.

Sign in at `/login`; administrators are directed to `/admin`.

## Password reset and email delivery

Local defaults use `MAIL_MODE=file`. Email messages stay in the private, ignored `server/.local-mail` folder; they are not sent to real inboxes or exposed through the website. After requesting a password reset or inviting a teammate, inspect the latest local messages with:

```bash
npm run mail:inbox
```

Open the link in the message. Reset links expire after 15 minutes and work once. A reset request never returns a token in the API response. Password changes invalidate all previous sessions. Email verification is not included in this version.

For real delivery, configure your SMTP provider in `server/.env`:

```dotenv
APP_URL=https://your-nexthire-domain.example
CLIENT_URL=https://your-nexthire-domain.example
MAIL_MODE=smtp
MAIL_FROM=NextHire <your-sender@your-domain.example>
SMTP_HOST=your-smtp-host
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-username
SMTP_PASSWORD=your-smtp-password
```

Use the provider's actual sender identity and credentials. Port 587 uses mandatory STARTTLS; for implicit TLS on port 465 use `SMTP_SECURE=true`. Certificate validation is not disabled. Production requires SMTP configuration and an HTTPS frontend origin. SMTP credentials are never needed in the React client.

`APP_URL` must be the frontend's exact origin; it is used in reset and invitation links. For local development it defaults to http://localhost:5173. There is no public mail-preview endpoint.

## Recruiter and company workflow

1. Register as a recruiter and open **Company profile**. A default company workspace is created if you have none.
2. Add company information and a logo. Upload PNG/JPEG/WebP images up to 3 MB; the browser reduces them to a compact image, and the API accepts at most 60 KB of image bytes. HTTPS logo URLs are also supported. SVG data uploads are rejected.
3. Create a job in a company you belong to. New posts from unverified recruiters remain private until approved.
4. Open **Get verified**, provide your company website and supporting information. An administrator reviews the request. This is manual recruiter review, not email or domain ownership verification.
5. Admin approval verifies the account and approves its pending posts. Public profiles and job details show the badge. Admin-hidden jobs remain hidden when edited by a recruiter.
6. Open **Hiring team** and invite a colleague. Invitations expire after seven days and can only be accepted by an active recruiter account with the invited email.
7. If SMTP is not configured locally, use `npm run mail:inbox` or copy the link shown to the authorised inviter. The colleague can register through that link and then accept it.

| Team role | Permissions                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------- |
| Owner     | Edit company, manage every company job/applicant, invite managers/recruiters, change roles and remove teammates |
| Manager   | Edit company, manage every company job/applicant, invite/remove recruiters and revoke invitations               |
| Recruiter | View the team, post/manage own company jobs and applicants, leave the team                                      |

The owner cannot be removed or demoted. Removed teammates lose company job/applicant access, including posts they previously authored. Their old work is retained for the company's owner and managers. Recruiters can own up to ten companies; a team supports up to 50 members and 50 pending invitations.

## Admin and moderation workflow

- **People & accounts:** suspend/restore candidate or recruiter accounts. Suspension revokes sessions and hides that recruiter's posts; restoration does not silently republish them. Admins cannot suspend administrator accounts through the panel.
- **Recruiter verification:** inspect supporting information, approve, request review or reject with feedback.
- **Job moderation:** approve/pending/hide/reject posts, record reasons and curate homepage featured jobs.
- **Job reports:** review concerns and optionally hide the associated post. Reporter identities are not shared with recruiters.
- **Support inbox:** read, reply and resolve contact messages. SMTP mode sends replies; file mode writes them locally. Failed delivery is not recorded as a sent reply.
- **Activity log:** inspect moderation and team actions. Passwords and raw reset/invitation tokens are not written to this log.

## Existing data and upgrade

Keep your existing database and private `.env`; do not overwrite them with another installation's settings. Merge the new variables from `.env.example`. Startup non-destructively associates old job posts with company workspaces, preserving their names and application history. Existing open posts stay published; future posts from unverified recruiters require moderation. No database deletion or destructive reset is needed.

For a local production-build check:

```bash
npm run build
```

Set `APP_URL=http://localhost:5000` and include `http://localhost:5000` in `CLIENT_URL`, keeping `NODE_ENV=development` for local HTTP. Then:

```bash
npm start
```

Open http://localhost:5000. Real production uses HTTPS, `NODE_ENV=production`, a persistent database and SMTP. The supplied Render configuration includes the new environment settings. No live deployment is created by extracting this package.

## Verification

```bash
npm run check
```

```bash
npm test
```

```bash
npm run build
```

The tests use isolated real MongoDB processes, not your normal database. See `docs/TESTING.md`, `docs/VERIFICATION.md` and `docs/API.md`. For this release's details, see docs/UPGRADE_v1.2.md; the previous release notes remain in docs/UPGRADE_v1.1.md. A commit message is included in `COMMIT_MESSAGE.txt`.

## CVs, photos and career profiles

Open **My profile** to upload a PDF CV (up to 5 MB) and a PNG/JPEG/WebP photo (up to 3 MB, maximum 20 million pixels). Photos are decoded, resized and re-encoded to WebP with metadata removed. CVs download as attachments.

Files are stored in the same MongoDB database through GridFS, in privateUploads.files and privateUploads.chunks. No writable hosting upload directory or third-party file service is required. Back up these collections with the rest of your database.

An application can use the current uploaded CV or the existing HTTPS resume-link flow. Each application retains the uploaded CV version submitted at that time; replacing/removing the profile CV does not change earlier applications. Reviewers cannot download a newer, unsubmitted profile CV. Download permissions are checked on each request against the application and current hiring-team membership. Administrators can review submitted application files. Removed company members lose review/download access.

Public discovery never includes the CV or email address. A current photo is public only for an active, discoverable profile; owners, accepted connections and authorised hiring reviewers can view the private profile photo. **Career details** lets candidates add/edit/remove education, experience, projects and certifications. Save the profile after editing its draft. These details are public when discovery is enabled; otherwise they are available to authorised reviewers after an application.

## Application stages

| Current stage              | Recruiter actions                | Candidate action |
| -------------------------- | -------------------------------- | ---------------- |
| Submitted                  | Reviewing, shortlisted, rejected | Withdraw         |
| Reviewing                  | Shortlisted, rejected            | Withdraw         |
| Shortlisted                | Hired, rejected                  | Withdraw         |
| Hired, rejected, withdrawn | No further transitions           | No withdrawal    |

Hiring reviewers must explicitly choose the next stage. Optional messages are visible to the candidate in the status timeline; they are not private recruiter notes. Previous records get an explicitly labelled imported-current-state entry. The system does not invent historical transitions that were never recorded.

## Notifications and activity emails

The header bell opens **Notifications**. Application submission/status/withdrawal and connection requests/acceptances create private activity records. Company owners/managers and an active job author receive relevant hiring activity. Users can mark one/all as read, filter unread/activity types and configure application/connection emails.

The bell/inbox refresh while visible, approximately every 30 seconds. The API also updates the count immediately after local read actions. A background worker checks persisted pending email records every five seconds and retries failed deliveries up to five attempts. It uses the same SMTP or local file transport configured above. File mode writes messages locally; it does not deliver to real inboxes. Email preference changes are checked again before delivery.

For public use, verify SMTP with a controlled mailbox. Delivery is retried, but an interruption after provider acceptance can produce a duplicate email. A database failure between saving a business action and queueing its notification is logged; the successful application/connection is retained. This release does not switch your standalone MongoDB requirement to replica-set transactions.

## Boundaries

Email verification, private recruiter notes/boards, direct messaging, interview scheduling, saved-search alerts, recommendation systems and payments remain future work. No automated AI hiring decision is implemented.

PDF uploads are restricted by size and header/end-marker checks and are served as authenticated attachments. This is not comprehensive PDF malware scanning. Archived CV versions are retained for application history; unused-file retention/purging is not automatic. Plan storage retention and malware scanning for an exposed production service.

Rate limits are per server process; a shared limiter is needed for multiple server instances. Search remains bounded regex search. Backup/restore, full accessibility testing, load testing and a penetration audit remain deployment work.

Do not commit private environment settings, local mail messages, personal CVs or node_modules. Install dependencies using the lockfile.
