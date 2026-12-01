import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const serverEnv = fileURLToPath(new URL('../server/.env', import.meta.url));
if (!existsSync(serverEnv)) {
  const template = readFileSync(new URL('../server/.env.example', import.meta.url), 'utf8');
  writeFileSync(
    serverEnv,
    template.replace('replace-with-at-least-32-random-characters', randomBytes(48).toString('hex')),
    { mode: 0o600 },
  );
  console.log('Created server/.env with a random authentication secret.');
} else console.log('Existing server/.env preserved.');
console.log('Next: start MongoDB, run npm run seed, then npm run dev.');
console.log('No MongoDB installed? npm run dev:demo uses a temporary MongoDB for local practice.');
