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
