# Operations, encrypted backup and recovery

Admin → Operations & recovery reports database connection state, API uptime, email/activation queues, backup records and grouped operational errors. It is an in-application operational view. It does not provide an external outage pager, crash collector, host metrics or an off-site backup service.

## Configure a recovery key and private disk

Run `npm run setup` once. It generates `BACKUP_ENCRYPTION_KEY` as a random base64-encoded 32-byte key if none exists. It never rotates a valid existing key. Keep an independent secure copy of that key; losing it makes those encrypted archives unrecoverable. Key IDs displayed in Operations identify keys and cannot decrypt an archive.

Set `BACKUP_DIR` to a persistent private directory. Relative paths resolve from `server/`. The directory is created with mode 0700 and new files with 0600 on systems supporting POSIX modes. Keep it outside public/static directories. The release excludes all archives and keys. Encrypted backups include private candidate files, contact details and authentication records; restrict access to downloads and to the key.

The default uncompressed export/decompression cap is 1 GiB. `BACKUP_MAX_BYTES` can be 1048576–10737418240. A too-large backup fails and removes its unfinished output; increasing a cap requires enough private disk and recovery time.

## Create and verify an archive

In Operations, confirm the current admin password. The additional HttpOnly, SameSite=Strict cookie lasts five minutes and is bound to the account/session version. It is cleared on sign-out. Confirm again after expiry or a password change. Then choose Create encrypted backup. Polling shows queued/creating/ready/failed; only ready archives can be downloaded or verified.

During export, the service waits for registered in-flight writes and briefly blocks new writes with HTTP 503 and Retry-After: 2. Public reads remain available. Normal API HTTP mutations, the legacy company-initialisation GET, view-tracking writes and built-in activity/mail workers participate. Stop separate scripts/older API instances/external writers before a controlled backup. MongoDB's own TTL deletion is independent of the barrier.

The encrypted `.nhbackup` file contains strict Extended JSON documents and collection/index metadata, streamed through gzip and AES-256-GCM. Its header is authenticated as additional data; the archive carries a final authentication tag. Each completed backup records a SHA-256 and key ID. Candidate CV/photo GridFS files and chunks are included. Runtime operation locks, schedule locks, error telemetry, backup-file metadata and backup scheduling settings are excluded; they are not business data and must not restore stale leases/schedules.

For a CLI backup from the project root:

```bash
npm run backup:create
```

Outputs a JSON receipt with archive filename, byte count and SHA-256. The filename is under the configured backup directory. The CLI needs your normal private server configuration and database access. Avoid concurrent backup requests.

To authenticate/decompress/check the full archive without restoring it, substitute the actual path:

```bash
npm run backup:verify -- --file /absolute/private/path/nexthire-BACKUP_ID.nhbackup
```

On Windows, use a quoted path such as `"C:\\NextHireBackups\\nexthire-BACKUP_ID.nhbackup"`. Verification checks the key, AEAD authentication, manifest, permitted collections and document counts, and removes its temporary private spool file. Wrong keys, truncated/tampered ciphertext and invalid archives are rejected. The dashboard's Verify archive uses the same implementation.

Download the encrypted file and copy it to independent storage. Keeping archives only on the same server does not protect against server/disk loss. Keep the key separately; do not include it beside a publicly shared archive.

## Automatic backup and retention

Scheduling is initially off. A password-confirmed admin can select every 6/12/24/168 hours, with 2–30 completed archives retained. Retention intentionally deletes the oldest completed files/records beyond that count after a new archive succeeds; choose a count that meets your recovery needs. Failed/unfinished records are not counted as usable recovery copies.

The API must run continuously and the disk must persist across restarts/deployments. A 60-second worker tick atomically claims due schedules and avoids a known concurrent backup request. This is best-effort scheduling, not an external scheduler SLA. Inspect failures in Operations and maintain independent monitoring. The temporary `dev:demo` launcher does not start automatic backups because its database is disposable.

## Restore into a new database

Use a trusted encrypted archive with its matching key. Stop application/worker processes if you are recovering a live deployment. Configure the normal source/server URI and key; the CLI connects to that MongoDB deployment and selects a separate target database name. Keep a recovery copy of the current database before switching services.

```bash
npm run backup:restore -- --file /absolute/private/path/nexthire-BACKUP_ID.nhbackup --target-database nexthire_recovered_v14
```

This creates documents and indexes in the named new empty database. It rejects the active database, source database, `admin`, `local`, `config`, invalid names and any target containing a collection. It never drops or overwrites existing collections. The entire archive authenticates and validates before the first insertion. A database/index failure after insertion begins may leave a partial **new target**; inspect that target, correct the cause and choose another empty target for the next attempt. The tool does not silently delete it or roll back the active database.

After a successful JSON receipt, verify record counts, account access, company permissions, job search, sample application timelines, GridFS CV/photo downloads and text/unique/TTL indexes in the restored target. Only then change the application `MONGODB_URI` to that database and restart one API version. Reconfigure scheduled backups in Operations, since scheduling/lock state is excluded. Do not rotate the recovery key until all retained older archives are accounted for.

Restore is intentionally a local operator command; there is no browser endpoint that can replace a database or accept untrusted uploaded archives.

## Error monitoring and service boundaries

Unexpected server errors receive an `X-Request-ID` and a public request reference. Grouped events store a code, allowlisted API area/route pattern, method, status, first/latest times and count. They omit request bodies, raw query strings, credentials, stack traces and raw error messages. Built-in backup/activity/payment failures have separate stable codes. Error records expire after 90 days. An admin can add a review note; a later occurrence reopens the group.

When the database itself is unavailable, persistent monitoring may also fail. Generic stderr messages and `/api/health` remain useful, but an independent external health/logging service is needed to detect a stopped process, disk failure or lost database. No external telemetry account is required by this release.

The application still uses standalone MongoDB and recoverable/idempotent operations rather than multi-document replica-set transactions. The archive is a coordinated logical export, not a physical snapshot or oplog replay. Plan separate database operations and recovery objectives for higher-volume production use.
