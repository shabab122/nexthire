import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { randomBytes, createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { requireAuth, clearSession } from '../middleware/auth.js';
import {
  validate,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
} from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import { sendMail } from '../lib/mail.js';

export const passwordsRouter = Router();
export const tokenHash = (token) => createHash('sha256').update(token).digest('hex');
const recoveryLimit = (limit) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many password requests. Please try again in 15 minutes.' },
  });
passwordsRouter.post('/forgot-password', recoveryLimit(8), async (req, res) => {
  const { email } = validate(forgotPasswordSchema, req.body);
  const start = Date.now();
  const token = randomBytes(32).toString('hex');
  const hash = tokenHash(token);
  const user = await User.findOneAndUpdate(
    {
      email,
      status: { $ne: 'suspended' },
      $or: [
        { passwordResetRequestedAt: { $lt: new Date(Date.now() - 60000) } },
        { passwordResetRequestedAt: { $exists: false } },
      ],
    },
    {
      $set: {
        passwordResetHash: hash,
        passwordResetExpiresAt: new Date(Date.now() + 15 * 60000),
        passwordResetRequestedAt: new Date(),
      },
    },
    { returnDocument: 'after' },
  );
  if (user) {
    try {
      await sendMail({
        to: user.email,
        subject: 'Reset your NextHire password',
        text:
          'Hello ' +
          user.name +
          ',\n\nUse this link to choose a new password:\n' +
          env.appUrl +
          '/reset-password#token=' +
          token +
          '\n\nThis link expires in 15 minutes and works once. If you did not request it, ignore this email.\n\nNextHire',
      });
    } catch {
      await User.updateOne(
        { _id: user._id, passwordResetHash: hash },
        {
          $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1, passwordResetRequestedAt: 1 },
        },
      );
      console.error(
        'Password recovery email could not be delivered. Check the configured mail transport.',
      );
    }
  }
  await delay(Math.max(0, 400 - (Date.now() - start)));
  res.json({
    message:
      'If an active account matches that email, a password reset link will be sent. Check your inbox and spam folder.',
  });
});
passwordsRouter.post('/reset-password', recoveryLimit(20), async (req, res) => {
  const { token, password } = validate(resetPasswordSchema, req.body);
  const passwordHash = await bcrypt.hash(password, 12);
  // Consume the token and replace the password in one atomic database write.
  const user = await User.findOneAndUpdate(
    {
      passwordResetHash: tokenHash(token),
      passwordResetExpiresAt: { $gt: new Date() },
      status: { $ne: 'suspended' },
    },
    {
      $set: { passwordHash },
      $inc: { sessionVersion: 1 },
      $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1, passwordResetRequestedAt: 1 },
    },
    { returnDocument: 'after' },
  );
  assert(user, 400, 'This reset link is invalid or expired. Request a new one.');
  clearSession(res);
  res.json({ message: 'Your password has been reset. Sign in with your new password.' });
});
passwordsRouter.post('/change-password', requireAuth, recoveryLimit(10), async (req, res) => {
  const { currentPassword, password } = validate(changePasswordSchema, req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  assert(
    await bcrypt.compare(currentPassword, user.passwordHash),
    400,
    'Your current password is incorrect.',
  );
  assert(
    currentPassword !== password,
    400,
    'Choose a password different from your current password.',
  );
  const passwordHash = await bcrypt.hash(password, 12);
  const changed = await User.findOneAndUpdate(
    { _id: user._id, passwordHash: user.passwordHash },
    {
      $set: { passwordHash },
      $inc: { sessionVersion: 1 },
      $unset: { passwordResetHash: 1, passwordResetExpiresAt: 1, passwordResetRequestedAt: 1 },
    },
  );
  assert(changed, 409, 'Your password changed in another session. Sign in again.');
  clearSession(res);
  res.json({ message: 'Password changed. All sessions were signed out. Please sign in again.' });
});
