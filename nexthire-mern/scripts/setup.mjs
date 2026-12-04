import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const serverEnv = fileURLToPath(new URL('../server/.env', import.meta.url));
if (!existsSync(serverEnv)) {
  const template = readFileSync(new URL('../server/.env.example', import.meta.url), 'utf8');
  writeFileSync(
    serverEnv,
    template
      .replace('replace-with-at-least-32-random-characters', randomBytes(48).toString('hex'))
      .replace('replace-with-base64-32-byte-backup-key', randomBytes(32).toString('base64')),
    { mode: 0o600 },
  );
  console.log('Created server/.env with a random authentication secret.');
} else {
  let current = readFileSync(serverEnv, 'utf8');
  if (!/^BACKUP_ENCRYPTION_KEY=/m.test(current)) {
    current +=
      '\n# Generated once for encrypted backups; keep this key with your recovery records.\nBACKUP_ENCRYPTION_KEY=' +
      randomBytes(32).toString('base64') +
      '\n';
    writeFileSync(serverEnv, current, { mode: 0o600 });
    console.log('Preserved existing settings and added a backup encryption key.');
  } else if (
    /^BACKUP_ENCRYPTION_KEY=(?:[\"\']?replace-with-base64-32-byte-backup-key[\"\']?|[\"\']{0,2})\s*$/m.test(
      current,
    )
  ) {
    current = current.replace(
      /^BACKUP_ENCRYPTION_KEY=.*$/m,
      'BACKUP_ENCRYPTION_KEY=' + randomBytes(32).toString('base64'),
    );
    writeFileSync(serverEnv, current, { mode: 0o600 });
    console.log('Generated a backup encryption key; other settings preserved.');
  } else console.log('Existing server/.env and backup key preserved.');
}
console.log('Next: start MongoDB, run npm run seed, then npm run dev.');
console.log('No MongoDB installed? npm run dev:demo uses a temporary MongoDB for local practice.');
