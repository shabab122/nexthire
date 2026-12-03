# NextHire v1.3.0 — Hiring Tools and Candidate Conversations

Built directly from the delivered nexthire-mern-v1.2.zip. React, Zustand, Express, Node.js and MongoDB are retained. Existing account, moderation, team, upload, application, profile and notification flows remain.

## Completed roadmap items

| Item | Feature                                     | Where to find it                                                                |
| ---- | ------------------------------------------- | ------------------------------------------------------------------------------- |
| 11   | Private recruiter notes and hiring board    | My job posts → Applicants → Open hiring board; Notes & interview on a candidate |
| 12   | Interview scheduling and reminders          | Applicant hiring tools; Interviews in either dashboard                          |
| 13   | Candidate–recruiter messaging, block/report | Message on an application; Messages; admin Message reports                      |
| 14   | Saved searches and new-job alerts           | Save this search on Find a job; Saved searches & alerts                         |
| 15   | Profile-based job recommendations           | For you in the candidate dashboard                                              |

Email verification remains deferred. The previously listed advanced job search, analytics/reports, production backup/monitoring and optional features are not added by this release.

## Upgrade an existing installation

1. Keep your existing database and private server/.env/client/.env settings.
2. Extract this source into a separate folder. Do not copy an old node_modules or client/dist directory.
3. Run npm ci from nexthire-mern.
4. Use npm run check, npm test and npm run build.
5. Stop the old local API process and start this version with npm start or npm run dev.

No database reset or new third-party account is required. Existing SMTP or local file-mail settings are reused. Node startup adds indexes and fills missing first-publication dates from the original job creation dates, without changing application stages or inventing old activity. The temporary demo continues to use a disposable database.

## Notes and hiring board

Notes are private to their author. A candidate, teammate or administrator cannot use the notes API to read another reviewer's notes. Current job-review permission is also required on every read, edit and delete. Removing a reviewer from a company revokes access. Notes are separate records; they never enter a candidate-visible timeline, notification or message.

A note can contain 3,000 characters; the UI paginates ten notes and accepts up to 50 per reviewer/application. Edits use a revision check. The board paginates each stage independently, supports the existing name/skills filters, and calls the existing status API. It preserves submitted/reviewing/shortlisted transitions and terminal hired/rejected/withdrawn states. Stage changes require an explicit selection.

## Interviews

Invitations attach to an application and reserve the candidate and primary organiser. They include title, start/end, validated timezone, video/phone/in-person format, joining details and candidate-visible instructions. Durations are 15–240 minutes; new times must be five minutes to one year ahead. Date entry uses the device timezone; participants see their own local time and the scheduled timezone.

The candidate can accept, decline or request another time. A requested time is a proposal; the original slot stays reserved. The hiring reviewer sends a revised invitation, which requires fresh acceptance. Only current job reviewers can inspect or change hiring-side interviews. Revisions protect against stale edits. A MongoDB lease serialises overlap checks for the candidate and primary organiser; an overlapping/concurrent change returns 409 rather than silently overwriting another schedule.

The reviewer can cancel with a note or complete an accepted interview after its end. Final application stages cancel upcoming interviews; a background reconciler repairs an interrupted cancellation. Histories show actual actions and actors. Repeated pending time requests are rejected, and an invitation is limited to 60 non-closing changes; declining/cancelling remains available. At most 30 interview records can be created per application.

A reminder is queued approximately one hour before an active interview. A short-notice invitation queues its reminder on the next worker check. Reminders and updates appear in-app and use the existing durable email queue. Delivery rechecks the invitation revision, current application state, recipient access and email preferences. Cancelled, superseded or removed-reviewer reminders are suppressed. This does not create an external calendar booking or video room; supply a meeting link yourself.

## Conversations and moderation

Messages are scoped to an application and an individual hiring reviewer. A candidate can start a thread with the current original job author; any authorised recruiter reviewer can start their own thread. Each candidate/reviewer pair has a separate conversation. Recruiters removed from the team lose read/send access; the candidate retains history with sending disabled for an unavailable reviewer.

Plain-text messages support 4,000 characters, durable history, read markers, unread counts and older-message pagination. The browser refreshes while visible, roughly every 15 seconds. A client-generated message reference prevents duplicate sends on retry. The server limits sends to 60 per ten minutes per user. No file attachments are introduced.

Either participant can block. Both can keep reading history and report received messages, while new sends and queued message emails are stopped. Only the participant who added a block can remove it; two blocks require two independent unblocks. Block checks apply when processing a send; an already accepted in-flight send may still appear.

Reports are private from the other participant. Administrators can see the reported message, explanation and participant names, then resolve/dismiss with a review note. Decisions enter the existing audit log. The report API does not provide general access to all conversations or private recruiter notes. Existing account suspension controls remain available.

## Saved searches and recommendations

A candidate can keep 20 saved searches using the existing keyword, location, category, type, arrangement, experience, currency, featured and sort fields. Search names are unique per candidate. Saving, editing or resuming a search begins alerts from that point onward; existing matches remain available through View matching jobs. Paused time is not replayed as a backlog.

The worker checks active searches approximately every minute, up to 20 new matches per search/check, with a persisted publication cursor. Notification event keys prevent duplicates for the same search/job. Pending moderated jobs become eligible at first approval. Old jobs are not repeatedly alerted on ordinary edits. Pausing/deleting/editing a search or hiding/closing a job suppresses stale queued email. Stored in-app history remains visible.

For you compares declared profile skills and project technologies with open-job skills, then uses location and recency to order matches. With skill data, at least one shared skill is required; unrelated jobs do not fill the result list. A profile without skill data gets labelled open opportunities to explore. Already-applied, closed, expired and unapproved jobs are excluded. An unmatched profile gets an honest empty state. Reasons are displayed, without a fit percentage or an automated hiring decision. No AI provider or API key is required.

## Runtime and persistence

The long-running Node API starts the activity worker (every 30 seconds) and existing email worker (every five seconds). Keep that process running for automatic reminders and job alerts. No extra cron account is required. An asleep/stopped host cannot run checks; missed interview reminders are not sent after the start time.

New collections: hiringnotes, interviews, schedulelocks, conversations, messages, messagereports and savedsearches. Back them up alongside existing notifications and GridFS collections. User notification preferences gain interviewEmails, messageEmails and jobAlertEmails; old preference updates remain compatible. Jobs gain publishedAt, and notification records gain context references used to recheck queued delivery.

This release continues to support standalone MongoDB. Business writes and activity publication do not use cross-document transactions: a database failure can leave a saved action without an alert. Errors are logged and periodic work retries; provider delivery remains at-least-once in a crash window. The archive contains source and locked dependencies, not credentials, runtime data or test-session helpers.
