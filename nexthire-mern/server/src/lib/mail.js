import nodemailer from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { env } from '../config/env.js';

// Deliberately not exposed by any API. Test code can inspect its own isolated delivery.
export const testOutbox = [];
let transport;
export async function sendMail({ to, subject, text }) {
  const message = { from: env.mailFrom, to, subject, text };
  if (env.mailMode === 'test') {
    testOutbox.push(message);
    return { delivery: 'test' };
  }
  if (env.mailMode === 'file') {
    const directory = fileURLToPath(new URL('../../.local-mail/', import.meta.url));
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(
      directory + Date.now() + '-' + randomBytes(4).toString('hex') + '.json',
      JSON.stringify({ ...message, createdAt: new Date().toISOString() }, null, 2),
      { mode: 0o600 },
    );
    return { delivery: 'local' };
  }
  transport ||= nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    requireTLS: !env.smtpSecure,
    auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPassword } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  await transport.sendMail(message);
  return { delivery: 'smtp' };
}
