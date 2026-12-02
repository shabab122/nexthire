# NextHire v1.2.0 — Candidate Profiles, Uploads and Application Activity

Built directly from the delivered v1.1 ZIP. The original stack, routes, accounts, admin controls, company membership and moderation are retained.

## Completed planned items

1. **#6 Uploads:** private PDF CVs; PNG/JPEG/WebP profile photos; server-side processing; GridFS storage; ownership/reviewer checks; immutable submitted CV references.
2. **#7 Career details:** education, experience, projects and certifications with validation, add/edit/remove controls, draft saving, public discovery and private applicant review.
3. **#8 Application workflow:** event history with actor/time/note, allowed transitions, terminal hired/rejected/withdrawn states, candidate withdrawal and compare-and-update concurrency controls.
4. **#9 Activity:** private notifications, unread bell, filters, read/read-all, activity email preferences and a persisted email queue with leases/retries.
5. **#10 Applicant filtering:** bounded name/headline/email search, exact skill matches, stage filter, sorting, counts and pagination within server-authorised jobs.

Email verification remains deferred, as requested.

## Compatibility

- Keep the existing database and private server/.env. No new environment variables are required.
- Run npm ci after installing this version; multer and sharp are new backend dependencies.
- Existing setup/development/demo/build/start/admin commands are retained.
- Uploaded files live inside the configured MongoDB database. A local ephemeral hosting disk is not used.
- Existing HTTPS resume links continue to work. Existing application records and soft-deleted jobs retain their history.
- Startup adds an imported-state history entry to older applications without history. It never fabricates earlier events.
- Recruiter status changes now follow the documented stage rules; company managers can update applications they are authorised to review.
- Company managers lose applicant-profile/CV access when removed from the team.
- A public community profile now includes career details and the current photo. Users control discovery in My profile.

## Storage and delivery

New MongoDB collections: notifications, privateUploads.files and privateUploads.chunks. Backups must include all three. Users add resumeFile/avatarFile references, candidateProfile and notificationPreferences. Applications add resumeFile snapshot metadata and history.

CV profile removal unlinks the current CV. Submitted files remain available to the original applicant and authorised application reviewers. A new, unsubmitted CV version is not shared automatically.

The activity email worker runs in normal and demo startup and is stopped during graceful shutdown. Delivery uses v1.1 SMTP/file settings. Queue claims are atomic, failed messages retry and current email preferences are rechecked. Full transactionally guaranteed event publication and provider-level exactly-once delivery are not claimed.

## Official implementation references

- MongoDB GridFS Node driver: https://www.mongodb.com/docs/drivers/node/current/crud/gridfs/
- Express Multer middleware: https://expressjs.com/en/resources/middleware/multer/
- Sharp constructor limits: https://sharp.pixelplumbing.com/api-constructor/
- Sharp output/metadata: https://sharp.pixelplumbing.com/api-output/
