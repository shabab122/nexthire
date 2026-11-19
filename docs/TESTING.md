# Verification

Run commands from the repository root:

```bash
npm ci
```

```bash
npm run check
```

```bash
npm test
```

```bash
npm run build
```

The integration suite creates an isolated real MongoDB 7.0.24 process and uses Supertest to exercise Express routes. It does not mock Mongoose or connect to your normal database. The binary download is required once on each supported machine. MongoDB’s test cache is capped at 256 MB, and Unix sockets/diagnostic collection are disabled for portability. These settings apply only to demo/test processes.

Covered behaviors:

- Actual database health; password hashing and HttpOnly/SameSite cookies.
- Registration validation, duplicate emails, recruiter company requirement.
- Role restrictions, server-controlled ownership, featured-field protection.
- Job CRUD permissions, regex escaping, search/filter/pagination and salary units.
- Six-featured-job API result limit, job details and malformed identifiers.
- Idempotent saved jobs and private saved lists.
- Candidate-only applications, HTTPS resume validation, duplicate prevention.
- Recruiter applicant access, status updates, private candidate details.
- Accurate role-specific dashboard summaries.
- Profile updates cannot elevate roles or change email/saved identifiers.
- Public discovery excludes private accounts, email, resume, and saved jobs.
- Connection uniqueness, recipient-only acceptance, participant-only removal.
- Foreign-origin and missing-Origin cookie writes are blocked.
- Contact validation and actual MongoDB persistence.
- Withdrawal restrictions, expired/closed job rejection, preserved history after deletion.
- Login errors, restored session, and logout behavior.

Manual browser checks for evaluation:

| Area           | Check                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| Home           | Exactly six featured jobs after seed; category counts load via API                                         |
| Search         | Search React; choose Remote; only matching jobs remain; refresh keeps URL filters                          |
| Empty state    | Use a nonsense search; clear filters restores results                                                      |
| Authentication | Register each role; failed login shows helpful error; refresh restores the session                         |
| Candidate      | Save a job, apply with an accessible resume, see the application in the dashboard                          |
| Recruiter      | Publish, edit, close a job; read applicants and change their status                                        |
| Ownership      | A second recruiter cannot edit the first recruiter’s job or read its applicants                            |
| Profile        | Update headline/skills; public discovery shows only opted-in fields                                        |
| Connections    | Send and accept a request from two accounts; decline/cancel/remove from dashboard                          |
| Contact        | Too-short messages are rejected; valid submission shows saved confirmation                                 |
| Keyboard       | Navigate with Tab; skip link works; dialog traps focus and Escape closes it                                |
| Mobile         | At 390px width, verify mobile navigation, single-column cards, readable forms, no horizontal page overflow |
| Production     | Build; serve through Express; reload a nested route; test authenticated changes from the configured origin |

The project uses semantic forms, labels, focus indicators, native modal dialogs, reduced-motion support, abortable requests, disabled submitting buttons, and explicit loading/error/empty states. Automated API tests and build checks do not constitute a full accessibility or production penetration audit.
