# NextHire — Job Portal & Career Network

Module 26 · MERN 16 Final Assignment · v1.0.0

A complete React, Zustand, Node.js, Express, and MongoDB assignment project. Candidates discover and save jobs, apply with a resume link, track applications, update profiles, and build connections. Recruiters publish and manage their own jobs and review applicants.

## Start here / প্রথমে যা করবেন

Install **Node.js 24 LTS** (tested; minimum 22.12) from [nodejs.org](https://nodejs.org/). Extract this ZIP and open a terminal **inside the `nexthire-mern` folder**, where the root `package.json` is located.

Verify your tools:

```bash
node --version
npm --version
```

### Option A: fastest local demo — no MongoDB installation

Run these commands one at a time:

```bash
npm ci
```

Installs the exact locked frontend/backend packages. Internet access is required for the first install.

```bash
npm run setup
```

Creates `server/.env` with a random JWT secret. Existing environment files are preserved.

```bash
npm run dev:demo
```

Starts React and Express with a **real, temporary MongoDB process** and fictional seed data. It is not a browser-only mock. The first run may download a MongoDB binary (around 80 MB on the tested Linux platform; size varies by platform). Keep the terminal open until the API reports it is ready.

Open **http://localhost:5173**. API health: http://localhost:5000/api/health.

**Demo data resets when the process stops.** Use Option B to keep registrations, jobs, applications, and profile changes. The demo requires a supported OS/CPU and internet access for its first MongoDB download; use Atlas or Docker if that download cannot run on your machine.

### Option B: persistent MongoDB — recommended for assignment work

1. Run `npm ci` and `npm run setup` if you have not already done so.
2. Choose **one** database route:
   - **Existing local MongoDB:** start your installed MongoDB service. The default URI is `mongodb://127.0.0.1:27017/nexthire`.
   - **Docker Desktop / Docker Engine:** start Docker, then run:

     ```bash
     docker compose up -d --wait
     ```

     This starts only MongoDB, bound to the local machine, with a persistent named volume. No replica-set initialization is required.

   - **MongoDB Atlas:** create a database user, allow your device’s IP in Network Access, and copy the Drivers connection string into `server/.env`:

     ```dotenv
     MONGODB_URI=mongodb+srv://YOUR_DB_USER:YOUR_URL_ENCODED_PASSWORD@YOUR_CLUSTER.mongodb.net/nexthire?retryWrites=true&w=majority
     ```

     Replace all placeholders with your actual details. URL-encode reserved characters in the password. Never commit this file.

3. Add the optional, non-destructive demo dataset:

   ```bash
   npm run seed
   ```

   This creates 12 jobs, 6 featured jobs, 8 community profiles, 2 demo login accounts, and 1 labeled demo application. Re-running preserves existing records and does not delete your data. Demo seeding is disabled when `NODE_ENV=production`.

4. Start both applications:

   ```bash
   npm run dev
   ```

5. Open http://localhost:5173. Use this same hostname consistently; switching between `localhost` and `127.0.0.1` changes the browser cookie origin. If you deliberately use another frontend origin, put that exact origin in `CLIENT_URL` and restart the API.

Stop development with **Ctrl+C**. To stop Docker’s MongoDB without deleting its data, run `docker compose stop`.

### Windows PowerShell

In the directory containing the downloaded ZIP:

```powershell
Expand-Archive .\Module_26_NextHire_MERN.zip -DestinationPath .\module26
```

```powershell
cd .\module26\nexthire-mern
```

Then run the same `npm ci`, `npm run setup`, and demo or persistent commands above. Each command works in PowerShell, CMD, Linux, and macOS unless marked otherwise.

## Demo sign-ins — local practice only

Available after `npm run seed` or when running `npm run dev:demo`:

| Account   | Email                   | Password        |
| --------- | ----------------------- | --------------- |
| Candidate | `candidate@example.com` | `Candidate123!` |
| Recruiter | `recruiter@example.com` | `Recruiter123!` |

The seeded company names, people, salaries, and application are fictional. The demo resume URL is an example placeholder; replace it with an accessible public resume link for your own applications. Community-only sample users have random, undisclosed passwords.

**Use an empty database and register your own accounts for a public deployment. Never expose these known demo accounts or seed your real database.**

## Assignment requirement mapping

| #     | Requirement                                 | Implemented page / behavior                                                                       | API                                                         |
| ----- | ------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1     | Home with 4–5 sections; top 6 featured jobs | Five sections: hero, featured jobs, categories, how it works, community CTA                       | `GET /api/jobs?featured=true&limit=6`, `GET /api/jobs/meta` |
| 2     | All Jobs                                    | Server-side search, location, category, arrangement, type, experience, currency, sort, pagination | `GET /api/jobs`                                             |
| 3     | Single Job Details                          | Description, responsibilities, requirements, benefits, salary, skills, deadline, apply/save       | `GET /api/jobs/:id`                                         |
| 4     | Login and register                          | Candidate/recruiter registration, login, HttpOnly cookie session, logout, protected pages         | `/api/auth/*`                                               |
| 5     | Registered users apply                      | Candidate application, cover letter, public HTTPS resume link, duplicate/deadline protection      | `POST /api/applications/:jobId`                             |
| 6     | Dashboard/profile                           | Edit profile; view application history and recruiter-updated status                               | `PUT /api/auth/profile`, `/api/dashboard/*`                 |
| 7     | Recruiter job management                    | Post, edit, close, delete own jobs; view applicants and update statuses                           | `POST/PUT/DELETE /api/jobs`, applicant/status endpoints     |
| 8     | Contact Us                                  | Validated contact form saved in MongoDB, clear success/error feedback, FAQ                        | `POST /api/contact`                                         |
| 9     | Header and footer                           | Shared navigation, account actions, mobile menu, accessible links                                 | Shared React layout                                         |
| Extra | Career networking                           | Opt-in public profiles, search, invitations, accept/decline/cancel/remove                         | `/api/people/*`                                             |
| Extra | Saved jobs                                  | Save/unsave once per job; private saved-job list                                                  | `/api/jobs/:id/save`, `/api/dashboard/saved`                |

Public job listings contain only open, unexpired jobs. Closed job details remain viewable; deleted jobs disappear from public pages. Deleting a job marks it removed in MongoDB so candidates retain application history. Featured jobs are curated seed records; new recruiter posts are immediately available on All Jobs and are not allowed to self-promote as featured.

## Try the complete workflow

1. Open the homepage and confirm six featured jobs load from the API.
2. Search for `React`, choose Remote, and inspect the resulting job.
3. Register a candidate, optionally opt into community discovery, and update your profile.
4. Use an actual **public HTTPS resume link**. For Drive, enable “Anyone with the link” viewer access.
5. Apply to a job with a note of at least 80 characters. Check your dashboard. A second application to the same job returns an error.
6. Log out. Log in as the seeded recruiter or create your own recruiter account and post a new job.
7. Only a job’s owner can edit it or view its applicants. The seeded recruiter owns the sample jobs.
8. Open Applicants, read an introduction, view a resume, and update a status.
9. Log back in as the candidate to see the updated status. Withdraw only a submitted/in-review/shortlisted application. A withdrawn application cannot be resubmitted or changed by the recruiter.
10. Send a community connection request; accept it from the recipient’s account. Manage it in Connections.
11. Submit the Contact form. A successful message is saved in the `contacts` collection; this project does not send email.

## Production build and verification

With persistent MongoDB configured:

```bash
npm run build
```

Builds the React SPA into `client/dist`.

```bash
npm start
```

Starts Express, which serves both `/api` and the built frontend. Open **http://localhost:5000** for this local production-build check. Before submitting authenticated forms on port 5000, add `http://localhost:5000` to the comma-separated `CLIENT_URL` in `server/.env`, then restart. Keep `NODE_ENV=development` for local HTTP. Real production uses HTTPS and `NODE_ENV=production`.

```bash
npm test
```

Runs integration tests against an isolated real MongoDB process. Your normal database is not used. The first run needs the test MongoDB binary download.

```bash
npm run check
```

Checks server/test/utility JavaScript syntax. `npm run build` separately checks the JSX/module build. See [docs/TESTING.md](docs/TESTING.md) for automated and manual coverage.

## GitHub submission — required

**The ZIP is your source package. Your assignment submission must be your own public GitHub repository URL.** This package has not been uploaded to a GitHub account or deployed automatically.

1. Sign in to GitHub and create a new **public**, empty repository, such as `module-26-nexthire-mern`. Do not add a README or `.gitignore` there because this project already includes them.
2. From the extracted `nexthire-mern` folder, run each command separately:

   ```bash
   git init -b main
   ```

   Initializes a new repository. Use this only for this new project folder. For an existing repository, inspect `git status` and keep its history.

   ```bash
   git status --short
   ```

   Verify that `.env`, `node_modules`, and `client/dist` are absent from tracked files. `.gitignore` excludes them.

   ```bash
   git add .
   ```

   ```bash
   git diff --cached --stat
   ```

   Review what will be uploaded. Check that no secrets or personal resume files are included.

   ```bash
   git commit -m "feat: build NextHire MERN job portal with applications and career networking"
   ```

   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/module-26-nexthire-mern.git
   ```

   Replace `YOUR_USERNAME` and the repository name with the repository you actually created.

   ```bash
   git push -u origin main
   ```

   Complete GitHub’s normal authentication if prompted. GitHub account passwords are not used as Git HTTPS passwords; use its supported credential manager or CLI authentication. Never paste a token into a source file or remote URL.

3. Open `https://github.com/YOUR_USERNAME/module-26-nexthire-mern` in a signed-out/private window. Confirm the code and README are visible. Submit that **public GitHub page URL**.
4. For future changes, work on feature branches and use pull requests.

Suggested GitHub description:

> A full-stack MERN job portal with candidate applications, recruiter dashboards, profile management, saved jobs, and career networking. React, Zustand, Express, and MongoDB.

Optional hosting instructions and example configurations are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Project organization

| Directory               | Purpose                                                                  |
| ----------------------- | ------------------------------------------------------------------------ |
| `client/src/pages`      | Public pages, auth, profiles, candidate/recruiter dashboards, networking |
| `client/src/components` | Shared layout, job cards, accessible forms, dialogs, feedback            |
| `client/src/store`      | Zustand session and notification state; no auth tokens in localStorage   |
| `client/src/lib`        | API helper, abortable data fetching, formatting                          |
| `server/src/routes`     | REST endpoints, ownership/role checks, bounded lists                     |
| `server/src/models`     | Users, jobs, applications, connections, contacts                         |
| `server/src/middleware` | Authentication, origin protection, error handling                        |
| `server/src/lib`        | Request schemas and safe error helpers                                   |
| `server/test`           | Database-backed integration tests                                        |
| `scripts`               | Setup, temporary demo, syntax check                                      |
| `docs`                  | API reference, deployment, testing, troubleshooting                      |

Data flow: React components → shared `fetch` helper → Express routes → validated/allowlisted fields → Mongoose → MongoDB. Zustand holds the signed-in user for UI state. The JWT stays in an HttpOnly cookie and is verified by the server on every protected API request.

## Boundaries and implementation choices

- Account role and email cannot be changed through profile editing. Register separate accounts to test each role.
- Passwords are hashed with bcrypt; login errors do not reveal whether an account exists. Passwords must be 8–72 bytes.
- Secure cookies are enabled in production. Same-origin hosting avoids third-party cookie restrictions. Mutating cookie-authenticated requests require a trusted `Origin`.
- Inputs are validated with Zod. Ownership is checked on the server, and MongoDB unique indexes prevent duplicate applications and connection pairs.
- Rich HTML is not accepted for job descriptions, introductions, or bios. React renders the text safely.
- Lists use server-side pagination. Regex search is escaped, but it is a simple search suitable for an assignment. Larger deployments should use indexed full-text search.
- Salary sorting requires a currency and salary period, so values with different units are not ranked together.
- File upload/storage, transactional email, email verification/password reset, direct messaging, moderation, recruiter verification, and admin analytics are outside this assignment’s stated functional requirements. Resume links and stored contact messages are fully implemented.
- The in-process rate limiter fits a single-instance assignment deployment; a multi-instance deployment should use a shared store. Logged-out JWTs remain cryptographically valid until expiry if a cookie is stolen; add server-side token revocation for a hardened production identity system.
- Server errors are shown safely. Database credentials and JWT secrets are read from environment variables and never bundled into the frontend.

## Official references

- [Express production security](https://expressjs.com/en/advanced/best-practice-security/)
- [Vite production build](https://vite.dev/guide/build.html)
- [MongoDB Atlas application connections](https://www.mongodb.com/docs/atlas/driver-connection/)
- [Deploy a Node Express app on Render](https://render.com/docs/deploy-node-express-app)
- [Add local code to GitHub](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)

Trouble running it? Start with [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).
