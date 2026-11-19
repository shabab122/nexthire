import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
const production = process.env.NODE_ENV === 'production';
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32 || secret.startsWith('replace-with-')) {
  throw new Error(
    'JWT_SECRET must be a private random value of at least 32 characters. Run npm run setup first.',
  );
}
const origins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((value) => value.trim());
for (const origin of origins) {
  const url = new URL(origin);
  if (url.origin !== origin || (production && url.protocol !== 'https:')) {
    throw new Error(
      'CLIENT_URL must contain exact origins, with HTTPS in production (no trailing slash).',
    );
  }
}
export const env = {
  production,
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/nexthire',
  jwtSecret: secret,
  origins,
  trustProxy: process.env.TRUST_PROXY === '1' ? 1 : false,
};
if (!Number.isInteger(env.port) || env.port < 1 || env.port > 65535)
  throw new Error('PORT is invalid.');
