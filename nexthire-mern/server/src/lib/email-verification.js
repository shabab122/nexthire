import { randomBytes, createHash } from 'node:crypto';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { sendMail } from './mail.js';
import { assert } from './errors.js';
export const verificationHash = (token) => createHash('sha256').update(token).digest('hex');
export async function issueEmailVerification(user, { sender = sendMail } = {}) {
  if (user.emailVerifiedAt) return { alreadyVerified: true };
  const token = randomBytes(32).toString('hex'),
    hash = verificationHash(token);
  const changed = await User.findOneAndUpdate(
    {
      _id: user._id,
      status: { $ne: 'suspended' },
      emailVerifiedAt: null,
      $or: [
        { emailVerificationRequestedAt: { $exists: false } },
        { emailVerificationRequestedAt: { $lte: new Date(Date.now() - 60000) } },
      ],
    },
    {
      $set: {
        emailVerificationHash: hash,
        emailVerificationExpiresAt: new Date(Date.now() + 24 * 3600000),
        emailVerificationRequestedAt: new Date(),
      },
    },
    { returnDocument: 'after' },
  );
  assert(changed, 429, 'Wait one minute before requesting another verification link.');
  try {
    await sender({
      to: user.email,
      subject: 'Verify your NextHire email',
      text:
        'Hello ' +
        user.name +
        ',\n\nConfirm that this email address belongs to you:\n' +
        env.appUrl +
        '/verify-email#token=' +
        token +
        '\n\nThe link expires in 24 hours and works once. Open it and choose Verify my email. If you did not create this account, ignore this email.\n\nNextHire',
    });
    return { alreadyVerified: false };
  } catch (error) {
    await User.updateOne(
      { _id: user._id, emailVerificationHash: hash },
      {
        $unset: {
          emailVerificationHash: 1,
          emailVerificationExpiresAt: 1,
          emailVerificationRequestedAt: 1,
        },
      },
    );
    throw error;
  }
}
export async function confirmEmailVerification(token) {
  const user = await User.findOneAndUpdate(
    {
      emailVerificationHash: verificationHash(token),
      emailVerificationExpiresAt: { $gt: new Date() },
      emailVerifiedAt: null,
      status: { $ne: 'suspended' },
    },
    {
      $set: { emailVerifiedAt: new Date(), emailVerificationVersion: 1 },
      $unset: {
        emailVerificationHash: 1,
        emailVerificationExpiresAt: 1,
        emailVerificationRequestedAt: 1,
      },
    },
    { returnDocument: 'after' },
  );
  assert(
    user,
    400,
    'This verification link is invalid or expired. Request another link from your account.',
  );
  return user;
}
