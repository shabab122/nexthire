# Delivery verification — NextHire v1.1.0

Verified on 1 December 2026 with Node.js 24.22.3 and npm 11.19.1. This record describes checks performed for this updated source package.

| Check                                      | Observed result                                                                                                  |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Server, test and utility JavaScript syntax | 37 files checked; passed                                                                                         |
| Real-MongoDB integration tests             | 46 passed; 0 failed; 0 skipped                                                                                   |
| React production build                     | Passed                                                                                                           |
| Production dependency audit                | npm audit --omit=dev reported 0 vulnerabilities at this check                                                    |
| Local file email transport                 | Message written to the documented private inbox and read by npm run mail:inbox                                   |
| Public browser pages                       | Homepage and company directory loaded actual API data                                                            |
| Company desktop layout                     | Visually inspected in the browser                                                                                |
| Mobile company directory                   | Actual application in a 390px iframe; document content width equalled its viewport width (375px after scrollbar) |
| Mobile password recovery page              | Visually inspected in the same 390px iframe; no horizontal document overflow                                     |

The original 24 integration tests pass alongside 22 new upgrade tests. New tests include recovery expiry/replay/concurrency, session revocation, administrative permissions, verification moderation, team membership boundaries/removal, safe logos, job reporting, support replies and non-destructive migration.

Authenticated admin/recruiter flows were verified through API integration tests; they were not manually signed into in this browser review. External SMTP delivery was not exercised because no real provider credentials were supplied. Tests use a dedicated in-memory email transport; local file delivery was checked separately. Verify your own SMTP sender and inbox delivery before public use.

The development preview was checked using the real compiled frontend served by the Express demo with temporary MongoDB. The temporary responsive harness and private local messages are excluded from the delivered archive. No hosting account deployment was performed.

The dependency audit is a point-in-time registry report. These checks do not constitute a complete accessibility, penetration, load or distributed-concurrency audit.
