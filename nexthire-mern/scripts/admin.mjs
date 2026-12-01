import { createInterface } from 'node:readline/promises';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase } from '../server/src/config/db.js';
import { User } from '../server/src/models/User.js';
import { validate, passwordSchema } from '../server/src/lib/validation.js';
import { z } from 'zod';

async function hiddenPassword(prompt) {
  if (!process.stdin.isTTY)
    throw new Error(
      'Use an interactive terminal, or provide ADMIN_EMAIL and ADMIN_PASSWORD in server/.env.',
    );
  process.stdout.write(prompt);
  const wasRaw = process.stdin.isRaw;
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    function finish(error) {
      process.stdin.off('data', read);
      process.stdin.setRawMode(Boolean(wasRaw));
      process.stdin.pause();
      process.stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    }
    function read(data) {
      for (const character of data.toString()) {
        if (character === '\u0003') {
          finish(new Error('Cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u007f' || character === '\b') value = value.slice(0, -1);
        else if (character >= ' ') value += character;
      }
    }
    process.stdin.on('data', read);
  });
}
try {
  let email = process.env.ADMIN_EMAIL;
  let name = process.env.ADMIN_NAME || 'NextHire Administrator';
  let password = process.env.ADMIN_PASSWORD;
  if (!email) {
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    name = (await terminal.question('Administrator name: ')).trim() || name;
    email = (await terminal.question('Administrator email: ')).trim();
    terminal.close();
  }
  if (!password) {
    password = await hiddenPassword('Password (hidden; at least 8 characters): ');
    const confirmation = await hiddenPassword('Confirm password: ');
    if (confirmation !== password) throw new Error('Passwords do not match.');
  }
  email = validate(z.email().trim().toLowerCase(), email);
  validate(passwordSchema, password);
  if (name.length < 2 || name.length > 80)
    throw new Error('Use a name between 2 and 80 characters.');
  await connectDatabase();
  if (await User.exists({ email }))
    throw new Error(
      'That email already has an account. This command never changes or promotes an existing account; use another email.',
    );
  await User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: 'admin',
    discoverable: false,
  });
  console.log('Administrator created. Sign in through the normal login page.');
  console.log('If temporary ADMIN_PASSWORD settings were used, remove them from server/.env now.');
} catch (error) {
  console.error('Administrator setup failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
