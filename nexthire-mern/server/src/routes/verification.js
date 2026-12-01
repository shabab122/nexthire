import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, safeUrl } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import { audit } from '../lib/audit.js';

export const verificationRouter = Router();
verificationRouter.use(requireAuth, requireRole('recruiter'));
verificationRouter.get('/', (req, res) =>
  res.json({ verification: req.user.recruiterVerification }),
);
verificationRouter.post('/', async (req, res) => {
  const data = validate(
    z.object({
      website: safeUrl.refine(Boolean, 'A company website is required'),
      evidence: z.string().trim().min(30).max(2000),
    }),
    req.body,
  );
  assert(
    req.user.recruiterVerification.status !== 'verified',
    409,
    'Your recruiter account is already verified.',
  );
  req.user.recruiterVerification = {
    ...data,
    status: 'pending',
    requestedAt: new Date(),
    adminNote: '',
  };
  await req.user.save();
  await audit(req.user, 'recruiter.requested_verification', req.user._id);
  res.json({
    verification: req.user.recruiterVerification,
    message:
      'Verification request submitted. An administrator will review your company information.',
  });
});
