import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { User } from '../models/User.js';
import { validate, registerSchema, loginSchema, profileSchema } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import { requireAuth, createSession, clearSession } from '../middleware/auth.js';
import { requireRole } from '../middleware/auth.js';
import { candidateProfileSchema } from '../lib/candidate-validation.js';
import { issueEmailVerification } from '../lib/email-verification.js';
import { recordOperationalError } from '../lib/monitoring.js';

export const authRouter = Router();
authRouter.put('/candidate-profile', requireAuth, requireRole('candidate'), async (req, res) => {
  req.user.candidateProfile = validate(candidateProfileSchema, req.body);
  await req.user.save();
  res.json({ user: req.user, message: 'Your career profile has been updated.' });
});
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Too many sign-in attempts. Try again in 15 minutes.' },
});
const dummyHash = await bcrypt.hash('not-a-real-account-password', 12);
authRouter.post('/register', authLimit, async (req, res) => {
  const data = validate(registerSchema, req.body);
  assert(
    !(await User.exists({ email: data.email })),
    409,
    'An account with this email already exists. Please sign in.',
  );
  const { password, ...profile } = data;
  const user = await User.create({
    ...profile,
    emailVerificationVersion: 1,
    passwordHash: await bcrypt.hash(password, 12),
  });
  await issueEmailVerification(user).catch(() =>
    recordOperationalError({ code: 'VERIFICATION_MAIL_FAILED', source: 'email-verification' }),
  );
  createSession(res, user);
  res.status(201).json({ user });
});
authRouter.post('/login', authLimit, async (req, res) => {
  const data = validate(loginSchema, req.body);
  const user = await User.findOne({ email: data.email }).select('+passwordHash');
  const matches = await bcrypt.compare(data.password, user?.passwordHash || dummyHash);
  assert(user && matches, 401, 'Email or password is incorrect.');
  assert(user.status !== 'suspended', 403, 'Your account is suspended. Please contact support.');
  createSession(res, user);
  res.json({ user });
});
authRouter.post('/logout', (_req, res) => {
  clearSession(res);
  res.json({ message: 'Signed out successfully.' });
});
authRouter.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));
authRouter.put('/profile', requireAuth, async (req, res) => {
  const data = validate(profileSchema, req.body);
  assert(
    req.user.role !== 'recruiter' || data.company.length >= 2,
    400,
    'A company name is required for recruiters.',
  );
  Object.assign(req.user, data);
  await req.user.save();
  res.json({ user: req.user, message: 'Your profile has been updated.' });
});
