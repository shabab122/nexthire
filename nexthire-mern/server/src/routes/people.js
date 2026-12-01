import { Router } from 'express';
import { z } from 'zod';
import { User, publicPerson } from '../models/User.js';
import { Connection } from '../models/Connection.js';
import { requireAuth } from '../middleware/auth.js';
import { validId, pagination, queryText, validate } from '../lib/validation.js';
import { assert, escapeRegex } from '../lib/errors.js';

export const peopleRouter = Router();
peopleRouter.get('/', async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = {
    discoverable: true,
    status: { $ne: 'suspended' },
    role: { $in: ['candidate', 'recruiter'] },
  };
  const q = queryText(req.query.q);
  if (q) {
    const regex = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: regex }, { headline: regex }, { company: regex }, { skills: regex }];
  }
  if (req.query.role) filter.role = validate(z.enum(['candidate', 'recruiter']), req.query.role);
  const [people, total] = await Promise.all([
    User.find(filter)
      .select('name role headline company location bio skills website recruiterVerification.status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  res.json({
    people: people.map((person) => ({
      ...person,
      verified: person.recruiterVerification?.status === 'verified',
      recruiterVerification: undefined,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
peopleRouter.get('/connections', requireAuth, async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 20);
  const filter = { $or: [{ requester: req.user._id }, { recipient: req.user._id }] };
  if (req.query.with) {
    const ids = validate(
      z
        .array(z.string().regex(/^[a-f\d]{24}$/i))
        .min(1)
        .max(50),
      queryText(req.query.with, 1300).split(','),
    );
    filter.$and = [{ $or: [{ requester: { $in: ids } }, { recipient: { $in: ids } }] }];
  }
  const [connections, total] = await Promise.all([
    Connection.find(filter)
      .populate('requester recipient', 'name role headline company location skills website')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Connection.countDocuments(filter),
  ]);
  res.json({ connections, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
peopleRouter.post('/:id/connect', requireAuth, async (req, res) => {
  const id = validId(req.params.id);
  assert(id !== req.user._id.toString(), 400, 'You cannot connect with yourself.');
  assert(
    await User.exists({
      _id: id,
      discoverable: true,
      status: { $ne: 'suspended' },
      role: { $in: ['candidate', 'recruiter'] },
    }),
    404,
    'This public profile is no longer available.',
  );
  const pairKey = [req.user._id.toString(), id].sort().join(':');
  assert(!(await Connection.exists({ pairKey })), 409, 'A connection or request already exists.');
  const connection = await Connection.create({ requester: req.user._id, recipient: id, pairKey });
  res.status(201).json({ connection, message: 'Connection request sent.' });
});
peopleRouter.patch('/connections/:id/accept', requireAuth, async (req, res) => {
  const connection = await Connection.findById(validId(req.params.id));
  assert(connection, 404, 'Connection request not found.');
  assert(
    connection.recipient.equals(req.user._id),
    403,
    'Only the recipient can accept this request.',
  );
  assert(connection.status === 'pending', 409, 'This request has already been accepted.');
  connection.status = 'accepted';
  await connection.save();
  res.json({ connection, message: 'You are now connected.' });
});
peopleRouter.delete('/connections/:id', requireAuth, async (req, res) => {
  const connection = await Connection.findById(validId(req.params.id));
  assert(connection, 404, 'Connection not found.');
  assert(
    connection.requester.equals(req.user._id) || connection.recipient.equals(req.user._id),
    403,
    'This connection does not belong to you.',
  );
  await connection.deleteOne();
  res.json({ message: 'Connection or request removed.' });
});
