import { Router } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import {
  BackupRecord,
  ErrorEvent,
  OperationSettings,
  OperationState,
} from '../models/Operations.js';
import { Notification } from '../models/Notification.js';
import { BillingOrder } from '../models/Billing.js';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { features } from '../config/features.js';
import { validate, validId, pagination } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import {
  createEncryptedBackup,
  backupPath,
  verifyEncryptedBackup,
  backupKeyId,
  applyBackupRetention,
} from '../lib/backups.js';
import { audit } from '../lib/audit.js';
const cookie = {
  httpOnly: true,
  secure: env.production,
  sameSite: 'strict',
  path: '/api/operations',
  maxAge: 5 * 60000,
};
export function createOperationsGrant(res, user) {
  res.cookie(
    'nh_ops',
    jwt.sign({ sub: String(user._id), sv: user.sessionVersion || 0 }, env.jwtSecret, {
      algorithm: 'HS256',
      issuer: 'nexthire',
      audience: 'nexthire-operations',
      expiresIn: '5m',
    }),
    cookie,
  );
}
function operationsGrantValid(req) {
  try {
    const payload = jwt.verify(req.cookies.nh_ops || '', env.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'nexthire',
      audience: 'nexthire-operations',
    });
    return (
      payload.sub === String(req.user._id) && (payload.sv || 0) === (req.user.sessionVersion || 0)
    );
  } catch {
    return false;
  }
}
function requireOperationsGrant(req, _res, next) {
  assert(operationsGrantValid(req), 403, 'Confirm your password to manage encrypted backups.');
  next();
}
export const operationsRouter = Router();
operationsRouter.use(requireAuth, requireRole('admin'));
const reauthLimit = rateLimit({
  windowMs: 15 * 60000,
  limit: 10,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
operationsRouter.post('/reauth', reauthLimit, async (req, res) => {
  const { password } = validate(
    z.object({ password: z.string().min(1).max(100) }).strict(),
    req.body,
  );
  const user = await User.findById(req.user._id).select('+passwordHash');
  assert(
    user && (await bcrypt.compare(password, user.passwordHash)),
    403,
    'Password confirmation failed.',
  );
  createOperationsGrant(res, user);
  res.json({ message: 'Backup access confirmed for five minutes.' });
});
operationsRouter.get('/status', async (req, res) => {
  const [latest, settings, state, openErrors, pendingMail, failedMail, pendingActivations] =
    await Promise.all([
      BackupRecord.findOne({ status: 'ready' })
        .sort({ completedAt: -1 })
        .select('completedAt bytes keyId verifiedAt'),
      OperationSettings.findById('global').lean(),
      OperationState.findById('global').select('mode maintenanceUntil').lean(),
      ErrorEvent.countDocuments({ resolvedAt: null }),
      Notification.countDocuments({ 'email.status': { $in: ['pending', 'sending'] } }),
      Notification.countDocuments({ 'email.status': 'failed' }),
      BillingOrder.countDocuments({ status: 'paid', fulfilledAt: { $exists: false } }),
    ]);
  res.json({
    version: '1.4.0',
    backupUnlocked: operationsGrantValid(req),
    database: mongoose.connection.readyState === 1 ? 'connected' : 'unavailable',
    uptimeSeconds: Math.floor(process.uptime()),
    maintenance: state?.mode === 'backup' && state.maintenanceUntil > new Date(),
    backup: {
      configured: Boolean(features.backupKey),
      keyId: backupKeyId(),
      latest,
      intervalHours: settings?.backupIntervalHours || 0,
      retention: settings?.retention || 7,
    },
    errors: { open: openErrors },
    queues: { pendingMail, failedMail, pendingActivations },
    services: {
      billingMode: features.billingMode,
      localAIEnabled: features.ollamaEnabled,
      model: features.ollamaModel,
    },
  });
});
operationsRouter.put('/settings', requireOperationsGrant, async (req, res) => {
  const data = validate(
    z
      .object({
        backupIntervalHours: z.union([
          z.literal(0),
          z.literal(6),
          z.literal(12),
          z.literal(24),
          z.literal(168),
        ]),
        retention: z.number().int().min(2).max(30),
      })
      .strict(),
    req.body,
  );
  assert(
    !data.backupIntervalHours || features.backupKey,
    409,
    'Configure the backup encryption key before enabling scheduled backups.',
  );
  await OperationSettings.updateOne({ _id: 'global' }, { $set: data }, { upsert: true });
  await audit(req.user, 'operations.settings', 'global', 'Backup interval/retention updated.');
  res.json({
    settings: data,
    message: 'Backup schedule saved. Retention applies to completed encrypted archives.',
  });
});
operationsRouter.get('/backups', async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 12);
  const [backups, total] = await Promise.all([
    BackupRecord.find().sort({ createdAt: -1 }).skip(skip).limit(limit).select('-filename').lean(),
    BackupRecord.countDocuments(),
  ]);
  res.json({ backups, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
operationsRouter.post('/backups', requireOperationsGrant, async (req, res) => {
  assert(features.backupKey, 503, 'Run npm run setup to configure the backup encryption key.');
  assert(
    !(await BackupRecord.exists({
      status: { $in: ['queued', 'creating'] },
      createdAt: { $gte: new Date(Date.now() - 10 * 60000) },
    })),
    409,
    'A backup is already pending.',
  );
  const record = await BackupRecord.create({ actor: req.user._id, kind: 'manual' });
  await audit(req.user, 'backup.queued', record._id);
  res
    .status(202)
    .json({
      backup: { _id: record._id, status: record.status },
      message: 'Encrypted backup queued. Writes briefly pause while its snapshot is exported.',
    });
  setImmediate(async () => {
    try {
      await createEncryptedBackup({ recordId: record._id, actor: req.user._id });
      const settings = await OperationSettings.findById('global');
      await applyBackupRetention(settings?.retention || 7);
    } catch {
      console.error('Encrypted backup failed. Review the operations dashboard.');
    }
  });
});
operationsRouter.get('/backups/:id/download', requireOperationsGrant, async (req, res) => {
  const record = await BackupRecord.findById(validId(req.params.id));
  assert(record, 404, 'Backup not found.');
  const path = backupPath(record);
  await audit(req.user, 'backup.downloaded', record._id);
  res.set('Cache-Control', 'private, no-store');
  res.download(path, record.filename);
});
operationsRouter.post('/backups/:id/verify', requireOperationsGrant, async (req, res) => {
  const record = await BackupRecord.findById(validId(req.params.id));
  assert(record, 404, 'Backup not found.');
  const result = await verifyEncryptedBackup(backupPath(record));
  await BackupRecord.updateOne({ _id: record._id }, { $set: { verifiedAt: new Date() } });
  await audit(req.user, 'backup.verified', record._id);
  res.json({
    result,
    message:
      'Encrypted archive authenticated and document counts verified. No database was changed.',
  });
});
operationsRouter.get('/errors', async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 12),
    filter = {};
  if (req.query.state === 'open') filter.resolvedAt = null;
  else if (req.query.state === 'resolved') filter.resolvedAt = { $ne: null };
  else if (req.query.state) assert(false, 400, 'Choose open or resolved errors.');
  const [events, total] = await Promise.all([
    ErrorEvent.find(filter).sort({ lastSeen: -1 }).skip(skip).limit(limit).lean(),
    ErrorEvent.countDocuments(filter),
  ]);
  res.json({ events, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
operationsRouter.patch('/errors/:id', async (req, res) => {
  const { note } = validate(
    z.object({ note: z.string().trim().min(5).max(1000) }).strict(),
    req.body,
  );
  const event = await ErrorEvent.findOneAndUpdate(
    { _id: validId(req.params.id), resolvedAt: null },
    { $set: { resolvedAt: new Date(), reviewNote: note } },
    { returnDocument: 'after' },
  );
  assert(event, 409, 'This error group is unavailable or already resolved.');
  await audit(req.user, 'operations.error_resolved', event._id, note);
  res.json({ event, message: 'Error group marked as reviewed. A new occurrence will reopen it.' });
});
