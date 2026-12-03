import { Router } from 'express';
import { z } from 'zod';
import { HiringNote } from '../models/HiringNote.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { applicationAccess } from '../lib/hiring-access.js';
import { pagination, validId, validate } from '../lib/validation.js';
import { assert } from '../lib/errors.js';

export const hiringRouter = Router();
hiringRouter.use(requireAuth, requireRole(['recruiter', 'admin']));
hiringRouter.get('/applications/:id/notes', async (req, res) => {
  await applicationAccess(req.params.id, req.user, { hiringOnly: true });
  const { page, limit, skip } = pagination(req.query, 10);
  const filter = { application: req.params.id, author: req.user._id };
  const [notes, total] = await Promise.all([
    HiringNote.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    HiringNote.countDocuments(filter),
  ]);
  res.json({ notes, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
hiringRouter.post('/applications/:id/notes', async (req, res) => {
  await applicationAccess(req.params.id, req.user, { hiringOnly: true });
  const { text } = validate(
    z.object({ text: z.string().trim().min(1).max(3000) }).strict(),
    req.body,
  );
  assert(
    (await HiringNote.countDocuments({ application: req.params.id, author: req.user._id })) < 50,
    409,
    'Keep up to 50 private notes for this applicant.',
  );
  const note = await HiringNote.create({ application: req.params.id, author: req.user._id, text });
  res.status(201).json({ note, message: 'Private note saved. Only you can see it.' });
});
hiringRouter.put('/notes/:id', async (req, res) => {
  const note = await HiringNote.findOne({ _id: validId(req.params.id), author: req.user._id });
  assert(note, 404, 'Private note not found.');
  await applicationAccess(note.application.toString(), req.user, { hiringOnly: true });
  const data = validate(
    z
      .object({ text: z.string().trim().min(1).max(3000), revision: z.number().int().min(0) })
      .strict(),
    req.body,
  );
  const updated = await HiringNote.findOneAndUpdate(
    { _id: note._id, author: req.user._id, __v: data.revision },
    { $set: { text: data.text }, $inc: { __v: 1 } },
    { returnDocument: 'after', runValidators: true },
  );
  assert(updated, 409, 'This note changed. Reload it before saving again.');
  res.json({ note: updated, message: 'Private note updated.' });
});
hiringRouter.delete('/notes/:id', async (req, res) => {
  const note = await HiringNote.findOne({ _id: validId(req.params.id), author: req.user._id });
  assert(note, 404, 'Private note not found.');
  await applicationAccess(note.application.toString(), req.user, { hiringOnly: true });
  await HiringNote.deleteOne({ _id: note._id, author: req.user._id });
  res.json({ message: 'Private note deleted.' });
});
