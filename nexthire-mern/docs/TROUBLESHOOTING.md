# Troubleshooting

Run one diagnostic command at a time from the project root.

| Symptom                                            | Cause and next step                                                                                                                                                                            |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm` or `node` is not recognized                  | Install Node.js 24 LTS, reopen the terminal, and run `node --version`. Expect `v24.x.x`.                                                                                                       |
| `ENOENT ... package.json`                          | The terminal is outside the extracted `nexthire-mern` folder. Change into the folder containing the root README and package.json.                                                              |
| JWT secret configuration error                     | Run `npm run setup`. If `.env` already exists with a placeholder, replace `JWT_SECRET` with a fresh random value of at least 32 characters. Do not share it.                                   |
| `ECONNREFUSED 127.0.0.1:27017`                     | MongoDB is not running. Start the installed MongoDB service, use Docker/Atlas, or run `npm run dev:demo`.                                                                                      |
| Docker daemon unavailable                          | Start Docker Desktop/Engine first. Run `docker info`; it should show server information. Then retry `docker compose up -d --wait`.                                                             |
| Port 27017 already in use                          | A local MongoDB may already be running. Use it instead of starting another container, or deliberately map another host port and update `MONGODB_URI`. Do not stop unrelated processes blindly. |
| Atlas authentication failure                       | Check database username/password, encoded special characters, the URI database name, and Atlas Network Access. Your Atlas website login is separate from your database user.                   |
| Demo binary download fails                         | First-run download requires internet and a supported OS/CPU. Use persistent MongoDB/Atlas/Docker rather than temporary demo mode if unavailable.                                               |
| Demo first run appears slow                        | The MongoDB binary may still be downloading, and seed passwords are being hashed. Wait for `NextHire demo API running...`. The frontend can start before the API finishes.                     |
| Port 5173 already in use                           | Vite intentionally refuses to silently select another port. Close your own old dev terminal with Ctrl+C, then retry. Do not kill unrelated processes.                                          |
| Port 5000 already in use                           | Close an earlier instance of this project. If changing API ports, update `PORT` and the Vite proxy target together.                                                                            |
| `This request origin is not allowed`               | `CLIENT_URL` does not match the exact frontend origin. Default: `http://localhost:5173`. Add your actual origin, no trailing slash, then restart the API.                                      |
| Login works, then appears lost                     | Use the same hostname and browser profile consistently. Cookies are HttpOnly and host-specific. For production, use HTTPS and the same-origin deployment guide.                                |
| No jobs on the homepage                            | Run `npm run seed` on a local practice database or start `npm run dev:demo`. Featured jobs are curated demo data; newly posted jobs appear on All Jobs.                                        |
| Profile/application rejected                       | Follow the visible validation error. Use HTTPS links, a note of 80+ characters, max 15 comma-separated skills, and an application deadline today or later.                                     |
| Resume does not open for recruiter                 | Change the file’s viewer permission to “Anyone with the link.” The app validates link format, not the external document’s permissions or existence.                                            |
| Duplicate application error                        | Each candidate can apply to a job once, including withdrawn history. Try a different job when practicing.                                                                                      |
| Cannot edit another recruiter’s post               | Ownership is enforced by the API. Sign in as its owner, or post your own job.                                                                                                                  |
| A deleted job still appears in application history | Intentional: job removal preserves the applicant’s history. It no longer appears publicly.                                                                                                     |
| Contact email does not arrive                      | Contact messages are stored in MongoDB, not emailed. Inspect the `contacts` collection in MongoDB Compass when evaluating.                                                                     |
| Production route reload is a 404                   | Use Express’s built SPA fallback, or configure your separate static host’s SPA fallback as described in the deployment guide.                                                                  |
| Git asks for identity                              | Configure Git’s user name/email using your own details before committing. Never put access tokens into the repository.                                                                         |

To check API/database readiness with a browser, open `http://localhost:5000/api/health`. Expect `{"status":"ok","database":"connected"}`. If using the production build locally, include `http://localhost:5000` in `CLIENT_URL` before using forms from that origin.

## v1.1 password, company and admin checks

- Reset request succeeds but no real email arrives: MAIL_MODE=file is local-only. Run npm run mail:inbox to inspect the private messages. For real delivery, configure MAIL_MODE=smtp and the provider settings. Unknown/suspended accounts intentionally return the same recovery message without producing an email.
- Reset/invitation link opens the wrong origin: set APP_URL to the exact frontend origin and restart the API. For npm start on local port 5000, also include http://localhost:5000 in CLIENT_URL.
- New job is missing publicly: unverified recruiters submit pending posts. Use the admin job moderation queue or request recruiter verification.
- Cannot access admin: public registration only supports candidate/recruiter accounts. Create an admin with npm run admin:create, or use the local-only seeded demo admin.
- Team link rejected: sign in as an active recruiter with the email that received the invitation. Expired, consumed or revoked invitations cannot be reused.
- Password change signs out every device: this is intentional. Sign in with the new password.
- Restored recruiter jobs are still hidden: administrators must review and approve posts separately after account restoration.
