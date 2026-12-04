import { Router } from 'express';
import { z } from 'zod';
import { Notification } from '../models/Notification.js';
import { requireAuth } from '../middleware/auth.js';
import { pagination, validId, validate } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import { notificationPreferenceKeys } from '../lib/notifications.js';

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);
notificationsRouter.get('/count', async (req, res) => {
  res.json({
    unread: await Notification.countDocuments({ recipient: req.user._id, readAt: null }),
  });
});
notificationsRouter.get('/preferences', (req, res) => {
  res.json({
    preferences: Object.fromEntries(
      Object.values(notificationPreferenceKeys).map((key) => [
        key,
        req.user.notificationPreferences?.[key] !== false,
      ]),
    ),
  });
});
notificationsRouter.put('/preferences', async (req, res) => {
  const preferences = validate(
    z
      .object(
        Object.fromEntries(
          Object.values(notificationPreferenceKeys).map((key) => [key, z.boolean().optional()]),
        ),
      )
      .strict(),
    req.body,
  );
  for (const [key, value] of Object.entries(preferences))
    req.user.set('notificationPreferences.' + key, value);
  await req.user.save();
  res.json({ preferences, message: 'Email preferences saved. In-app activity remains available.' });
});
notificationsRouter.get('/', async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 12);
  const filter = { recipient: req.user._id };
  if (req.query.unread) {
    validate(z.literal('true'), req.query.unread);
    filter.readAt = null;
  }
  if (req.query.group)
    filter.group = validate(
      z.enum(['applications', 'connections', 'interviews', 'messages', 'jobs', 'billing']),
      req.query.group,
    );
  const [notifications, total, unread] = await Promise.all([
    Notification.find(filter)
      .select('title message actionUrl group readAt createdAt')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipient: req.user._id, readAt: null }),
  ]);
  res.json({
    notifications,
    unread,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
notificationsRouter.post('/read-all', async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user._id, readAt: null },
    { $set: { readAt: new Date() } },
  );
  res.json({ message: 'All notifications marked as read.' });
});
notificationsRouter.patch('/:id/read', async (req, res) => {
  const notification = await Notification.findOne({
    _id: validId(req.params.id),
    recipient: req.user._id,
  });
  assert(notification, 404, 'Notification not found.');
  if (!notification.readAt) {
    notification.readAt = new Date();
    await notification.save();
  }
  res.json({ message: 'Notification marked as read.' });
});
