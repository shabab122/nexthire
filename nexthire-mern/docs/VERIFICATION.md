# Delivery verification — NextHire v1.2.0

Verified on 2 December 2026 (Asia/Dhaka) with Node.js 24.22.3 and npm 11.19.1. This package extends the supplied v1.1 ZIP rather than replacing the project.

| Check                                      | Observed result                                                                                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Server, test and utility JavaScript syntax | 45 files checked; passed                                                                                                                      |
| Real-MongoDB integration tests             | 69 passed; 0 failed; 0 skipped                                                                                                                |
| React production build                     | Passed                                                                                                                                        |
| Production dependency audit                | npm audit --omit=dev reported 0 vulnerabilities at this check                                                                                 |
| Photo processing                           | Real Sharp image decoding and WebP output exercised                                                                                           |
| Career editor in browser                   | Added a project, saved it through the actual API and reviewed the persisted entry as a recruiter                                              |
| Notification inbox in browser              | Mark-all-read persisted; unread count displayed 0                                                                                             |
| Recruiter workspace in browser             | Applicant name search, full candidate review and shortlist update with a message and timeline                                                 |
| Explicit stage selection                   | All three visible applicant update buttons disabled until a next stage is chosen                                                              |
| Responsive layout                          | Profile, career editor, inbox and applicants inspected in an actual 390px iframe; document width and content width both 375px after scrollbar |

The original 24 portal tests and 22 v1.1 upgrade tests pass alongside 23 new v1.2 tests. Coverage includes GridFS/private CV access, submitted CV versions, invalid/oversized files, image processing/privacy, all career sections and validation, public versus hiring-team profiles, manager permissions, allowed/terminal/concurrent stage transitions, honest legacy history import, combined applicant filtering/pagination, private notifications, read isolation, connection events, email preferences, persisted delivery/retries/atomic claims and access revocation after team removal.

Browser checks used the actual compiled frontend and Express API with temporary real MongoDB and fictional demo accounts. A separate local test harness supplied those test-account sessions and the narrow viewport. Its helpers, database, screenshots and QA-only routes are not included in the delivered source.

Email delivery tests use the isolated in-memory transport. No real provider credentials or external SMTP delivery were used for this release. Configure the existing SMTP settings and verify delivery to a controlled mailbox before public use. Email verification remains deferred.

These checks cover the tested scenarios; they are not a complete accessibility, penetration, load or distributed-system audit. The dependency audit is a point-in-time registry report. No hosting deployment was performed.

## Source provenance

Input: nexthire-mern-v1.1.zip

Input SHA-256: f92c2f17d1e004f80006baaffd93672cc4c283628088914ba11c4548cbd48e2c

The archive retains the original source paths and adds the v1.2 implementation, tests and documentation. Dependencies and generated build output are excluded; use the supplied install/build commands.
