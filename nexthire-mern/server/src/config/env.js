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
  appUrl: process.env.APP_URL || origins[0],
  mailMode: process.env.MAIL_MODE || (production ? 'smtp' : 'file'),
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPassword: process.env.SMTP_PASSWORD || '',
  mailFrom: process.env.MAIL_FROM || 'NextHire <noreply@example.com>',
};
const appUrl = new URL(env.appUrl);
if (appUrl.origin !== env.appUrl || (production && appUrl.protocol !== 'https:'))
  throw new Error('APP_URL must be an exact frontend origin, with HTTPS in production.');
if (!['smtp', 'file', 'test'].includes(env.mailMode) || (production && env.mailMode !== 'smtp'))
  throw new Error('MAIL_MODE must be smtp, file (local development), or test (automated tests).');
if (env.mailMode === 'test' && process.env.NODE_ENV !== 'test')
  throw new Error('Test mail transport is only available with NODE_ENV=test.');
if (
  env.mailMode === 'smtp' &&
  (!env.smtpHost ||
    !process.env.MAIL_FROM ||
    !Number.isInteger(env.smtpPort) ||
    env.smtpPort < 1 ||
    env.smtpPort > 65535)
)
  throw new Error('Configure SMTP_HOST, SMTP_PORT and MAIL_FROM before enabling SMTP delivery.');
if (!Number.isInteger(env.port) || env.port < 1 || env.port > 65535)
  throw new Error('PORT is invalid.');
