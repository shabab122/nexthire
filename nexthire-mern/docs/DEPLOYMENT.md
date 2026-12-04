# Deployment

No site has been deployed by this ZIP. Deployment needs your own GitHub repository and MongoDB Atlas credentials. Hosting costs and plans depend on the provider; review them in your account before creating a service.

## Recommended: one Render web service + Atlas

Express serves the built React application and the API at one origin. This matches the local architecture and keeps HttpOnly cookies first-party.

1. Push the code to your public GitHub repository using the README instructions.
2. Create an **empty** MongoDB Atlas database for deployment. Create a database user with access limited to this application database. Configure Network Access for the hosting provider’s outbound IP addresses.
3. In Render, create a Node web service from your repository. Set the repository root as the service root (leave Root Directory blank).
4. Configure:

   | Setting       | Value                                   |
   | ------------- | --------------------------------------- |
   | Runtime       | Node                                    |
   | Node version  | 24                                      |
   | Build command | `npm ci --include=dev && npm run build` |
   | Start command | `npm start`                             |
   | Health check  | `/api/health`                           |

5. Set environment variables:

   | Variable                      | Production value                                                                                    |
   | ----------------------------- | --------------------------------------------------------------------------------------------------- |
   | `NODE_ENV`                    | `production`                                                                                        |
   | `MONGODB_URI`                 | Your private Atlas connection string, including the database name                                   |
   | `JWT_SECRET`                  | A fresh random secret of at least 32 characters; use the host’s generated secret                    |
   | `CLIENT_URL`                  | The exact HTTPS service origin, e.g. `https://YOUR-ACTUAL-SERVICE.onrender.com` (no trailing slash) |
   | `TRUST_PROXY`                 | `1` for the documented single reverse-proxy setup                                                   |
   | `MONGOMS_DISABLE_POSTINSTALL` | `1` (the deployed app uses Atlas, not the demo binary)                                              |

   Do not set `VITE_API_URL`: the default `/api` is correct. Render supplies `PORT`; the server listens on it.

6. Deploy. A database connection error prevents startup; fix Atlas credentials/IP access and redeploy if needed.
7. Visit the actual HTTPS origin and `/api/health`. Register your own recruiter account, create real or clearly labeled assignment jobs, then register a candidate to test applications.
8. Reload a direct route such as `/jobs` or `/dashboard` to verify the SPA fallback. Test login, logout, application, profile edit, and an ownership denial from a second recruiter.
9. Add the verified live URL to your GitHub README and submit the public GitHub URL.

`render.yaml` includes a Blueprint configuration for the same architecture. Supply `MONGODB_URI` and `CLIENT_URL` in your dashboard. Do not run the local demo or demo seed in production.

## Optional: Vercel frontend with Render backend

Use a **same-origin reverse proxy** for `/api`, so the browser still sees first-party cookies:

1. Deploy the backend to Render as above. Its service can serve both API and frontend even if your users enter through Vercel.
2. Create `client/vercel.json` by copying `docs/vercel.example.json`. Replace `YOUR-ACTUAL-BACKEND` with your real Render service hostname.
3. Create a Vercel project using the repository. Configure Root Directory `client`, framework Vite, output `dist`. Enable access to files outside the root so npm workspaces can read the root lockfile. Use an install command that installs the root workspaces and a build command `npm run build`. Verify these settings in the provider UI for its current workspace handling.
4. Leave `VITE_API_URL=/api`. The proxy rewrite routes requests to Render.
5. Put the exact Vercel production origin in the backend’s `CLIENT_URL` (comma-separated with its Render origin if using both).
6. Verify that the proxy preserves the browser’s `Origin` header. If it rewrites `Origin`, configure it correctly; do not disable origin checks.
7. Test cookie login and a protected update through Vercel before submission. Preview deployments use different origins and must be explicitly allowed if you intend to support them.

Do not directly point a frontend at a backend on another site and expect SameSite=Lax cookies to work reliably. The reverse-proxy or single-origin setup is the supported deployment configuration for this project.

## Limits

Demo/test MongoDB uses temporary local files and is not a production database. Contact forms save messages in MongoDB; there is no email delivery integration or support mailbox. Public profiles are optional; resumes stay private except when a candidate applies.

Official documentation: [Render Express](https://render.com/docs/deploy-node-express-app), [Vite deployment](https://vite.dev/guide/static-deploy.html), [Atlas connection setup](https://www.mongodb.com/docs/atlas/driver-connection/).

## v1.1 mail and administrator settings

Production now requires APP_URL (exact HTTPS frontend origin), MAIL_MODE=smtp, MAIL_FROM, SMTP_HOST and SMTP_PORT. Configure SMTP_USER/SMTP_PASSWORD if the provider requires authentication. Port 587 uses mandatory STARTTLS; port 465 uses SMTP_SECURE=true. Render's supplied blueprint includes these fields. Keep secrets in the hosting environment, never in React variables.

Use npm run admin:create to create a new private administrator. Never seed the known demo accounts on a public deployment. Existing private .env/database values should be retained; merge the new variables from the template.

Deployments without SMTP fail configuration validation in production instead of silently writing recovery messages to local files. Test actual inbox delivery with a controlled recipient before public use. This source package has not been deployed to an external account.

## v1.3 activity runtime

Keep the Node/Express API running for automatic interview reminders and saved-search alerts. Normal npm start and local demo startup launch the workers; no additional service credentials or cron provider is required. A stopped/asleep process cannot perform background checks. Chat and notification reads use browser polling.

Include the new hiringnotes, interviews, schedulelocks, conversations, messages, messagereports and savedsearches collections in database backups alongside notifications and GridFS. Preserve the existing .env and SMTP configuration when upgrading. See UPGRADE_v1.3.md for delivery/retry boundaries and first-publication migration.

## v1.4 operations, payment and local AI runtime

Keep the existing stack and persistent MongoDB, including private GridFS. Upgrade details: UPGRADE_v1.4.md. Production must use `BILLING_MODE=off`, `sslcommerz_sandbox` or `sslcommerz_live`; the example's demo setting is refused in production. Provider checkout requires your own merchant credentials, explicit BDT prices, verified payer email and publicly reachable HTTPS `PUBLIC_API_URL` callbacks. Run your own merchant sandbox acceptance before live mode. Preserve TLS verification and browser Origin protections; only the provider form routes bypass the latter and require their own signature/validation.

New collection families include jobviews, cvdrafts/cvreviews, billingorders/billingentitlements and operations metadata/locks/errors. Model indexes build at startup. The optional backup worker starts with the normal API, is initially disabled in settings, and needs a persistent private backup disk and separately retained encryption key. Backups include registered business collections and GridFS; they deliberately exclude runtime locks, scheduling/error telemetry and backup-file metadata. Independently copy encrypted archives off-server and rehearse restore into a new database. See OPERATIONS.md for application-consistency limits and recovery verification.

The local Ollama process is a separate administrator-managed service. Keep it reachable privately from the API, install the selected model, and budget hardware/timeouts yourself. In a container, loopback refers to that container. When unavailable, CV review explicitly falls back to a basic checklist. See BILLING_AI.md. This release does not provision a merchant account, SMTP provider, local model, external uptime pager or cloud backup bucket.

New account verification links reuse APP_URL and the existing SMTP transport. Legacy accounts are not locked out or falsely marked verified. Test your controlled mailbox, HTTPS link, resend invalidation, fragment handling and the explicit confirmation button. New account activity emails wait for verification; in-app notifications continue.
