# Delivery verification — NextHire v1.3.0

Verified on 3 December 2026 (Asia/Dhaka), with Node.js 24.22.3 and npm 11.19.1. This release was developed from the delivered v1.2 source ZIP, preserving its original source paths and technology stack.

| Check                                      | Observed result                                                                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Server, test and utility JavaScript syntax | 60 files checked; passed                                                                                                                                 |
| Real-MongoDB integration tests             | 111 passed; 0 failed; 0 skipped                                                                                                                          |
| Prior-version regression coverage          | All 69 previous tests retained and passed                                                                                                                |
| New feature coverage                       | 42 new integration tests passed                                                                                                                          |
| React production build                     | Passed; 1,780 modules transformed                                                                                                                        |
| Production dependency audit                | npm audit --omit=dev reported 0 vulnerabilities at this check                                                                                            |
| Hiring board in browser                    | All stages and counts loaded; explicit status selection; private note saved through the actual API                                                       |
| Interview in browser                       | Recruiter sent an invitation; candidate accepted with a message and submitted a different-time request; history reflected each action                    |
| Messaging in browser                       | Recruiter message and candidate reply persisted; recipient unread count cleared on reading                                                               |
| Report moderation in browser               | Fictional received message reported; admin reviewed the correct content and saved a resolved decision                                                    |
| Saved search in browser                    | Current React/Remote filters were retained; saved search appeared in the dashboard; pause/resume worked                                                  |
| Recommendations in browser                 | Final profile-skill filtering showed relevant Frontend Developer and Full Stack Engineer roles with matching skills                                      |
| Responsive layout                          | Hiring board, interviews, conversation, saved searches and recommendations checked in a 390px iframe; document/content widths both 375px after scrollbar |

The original 69 tests cover accounts, password recovery, admin permissions, recruiter verification, company teams, moderation, CV/photo upload, career profiles, application workflow/history, notifications and applicant filtering. New tests exercise author-only notes, board compatibility, interview access/validation/overlap/concurrency/stale changes/responses/reminders, private messaging/retries/read cursors/pagination/blocking/report moderation, saved-search privacy/validation/quota races/new-publication cursors/deduplication/state checks, recommendations/empty/fallback cases, cancellation recovery and revoked-team access.

Browser checks used the real compiled frontend, Express API and temporary real MongoDB, with fictional local demo accounts. A separate test harness supplied test-account sessions and a narrow viewport. No test-only session helpers, runtime databases, screenshots or preview routes are shipped in the source archive. The final recommendation change was rebuilt, retested and reviewed again at desktop and narrow widths.

The normal Node startup and local demo launch the persisted activity/email workers. Browser QA ran the activity worker but did not send external email. Automated delivery checks used the isolated test mail transport. Real SMTP provider delivery was not exercised; verify your configured sender with a controlled mailbox before public use.

No live hosting deployment was performed. Email verification remains deferred. These results cover the tested scenarios and are not a complete accessibility, penetration, load or distributed-system audit. The dependency audit is a point-in-time registry report; delivery/retry boundaries are documented in UPGRADE_v1.3.md.

## Source provenance

Input: nexthire-mern-v1.2.zip

Input SHA-256: 016ab66bbabc4c8f8e64df77228c24a7d1a45a24b801e3d76349f0e634625881

The archive retains all 107 original source paths. Locked dependency versions are retained; no new third-party service credentials are required. Generated build output and node_modules are excluded. Run the included install/build commands.
