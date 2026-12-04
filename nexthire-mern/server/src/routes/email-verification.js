import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../lib/validation.js';
import { issueEmailVerification, confirmEmailVerification } from '../lib/email-verification.js';
export const emailVerificationRouter = Router();
emailVerificationRouter.get('/email-verification', requireAuth, async (req, res) => {
  const user = await User.findById(req.user._id).select(
    'email emailVerifiedAt +emailVerificationRequestedAt',
  );
  res.json({
    email: user.email,
    verified: Boolean(user.emailVerifiedAt),
    verifiedAt: user.emailVerifiedAt || null,
    canResendAt: user.emailVerificationRequestedAt
      ? new Date(user.emailVerificationRequestedAt.getTime() + 60000)
      : null,
  });
});
emailVerificationRouter.post(
  '/email-verification/resend',
  requireAuth,
  rateLimit({
    windowMs: 3600000,
    limit: 10,
    keyGenerator: (req) => String(req.user._id),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  }),
  async (req, res) => {
    const result = await issueEmailVerification(req.user);
    res.json({
      message: result.alreadyVerified
        ? 'Your email is already verified.'
        : 'Verification email sent. Check your inbox and spam folder.',
    });
  },
);
emailVerificationRouter.post(
  '/email-verification/confirm',
  rateLimit({ windowMs: 15 * 60000, limit: 25, standardHeaders: 'draft-8', legacyHeaders: false }),
  async (req, res) => {
    const { token } = validate(
      z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
      req.body,
    );
    await confirmEmailVerification(token);
    res.json({
      verified: true,
      message: 'Email verified. Sign in to continue if you are using another device.',
    });
  },
);
