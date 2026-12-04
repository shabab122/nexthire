import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { CvDraft, CvReview } from '../models/CvDraft.js';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validId } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import { cvSchema, cvFromProfile, buildCvPdf, reviewCv } from '../lib/cv.js';
import { storeFile } from '../lib/files.js';
export const cvRouter = Router();
cvRouter.use(requireAuth, requireRole('candidate'));
cvRouter.get('/draft', async (req, res) => {
  const draft = await CvDraft.findOne({ owner: req.user._id }).lean();
  res.json({ draft: draft || { data: cvFromProfile(req.user), __v: -1 }, saved: Boolean(draft) });
});
cvRouter.put('/draft', async (req, res) => {
  const { revision, data } = validate(
    z.object({ revision: z.number().int().min(-1), data: cvSchema }).strict(),
    req.body,
  );
  let draft;
  if (revision === -1) {
    assert(
      !(await CvDraft.exists({ owner: req.user._id })),
      409,
      'This CV draft already exists. Refresh before saving.',
    );
    draft = await CvDraft.create({ owner: req.user._id, data });
  } else {
    draft = await CvDraft.findOneAndUpdate(
      { owner: req.user._id, __v: revision },
      { $set: { data }, $inc: { __v: 1 } },
      { returnDocument: 'after' },
    );
    assert(draft, 409, 'This draft changed. Refresh before saving again.');
  }
  res.json({
    draft,
    saved: true,
    message: 'CV draft saved. Your profile and submitted applications are unchanged.',
  });
});
cvRouter.get('/profile-source', (req, res) => res.json({ data: cvFromProfile(req.user) }));
cvRouter.get('/draft/pdf', async (req, res) => {
  const draft = await CvDraft.findOne({ owner: req.user._id });
  assert(draft, 404, 'Save your CV draft before downloading.');
  const bytes = await buildCvPdf(validate(cvSchema, draft.data));
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': 'attachment; filename="NextHire-CV.pdf"',
    'Cache-Control': 'private, no-store',
  });
  res.send(bytes);
});
cvRouter.post('/draft/use', async (req, res) => {
  const { revision } = validate(z.object({ revision: z.number().int().min(0) }).strict(), req.body);
  const draft = await CvDraft.findOne({ owner: req.user._id, __v: revision });
  assert(draft, 409, 'Save or reload the current CV draft before using it.');
  const bytes = await buildCvPdf(validate(cvSchema, draft.data));
  const file = await storeFile(bytes, 'NextHire-CV.pdf', 'application/pdf', req.user._id, 'resume');
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { resumeFile: file } },
    { returnDocument: 'after' },
  );
  res.json({
    user,
    file,
    message:
      'This CV is now selected for future applications. Existing applications keep their submitted version.',
  });
});
const reviewLimit = rateLimit({
  windowMs: 3600000,
  limit: 8,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
cvRouter.post('/reviews', reviewLimit, async (req, res) => {
  const data = validate(
    z
      .object({
        revision: z.number().int().min(0),
        useAI: z.boolean(),
        jobDescription: z.string().trim().max(6000).default(''),
        language: z.enum(['en', 'bn']).default('en'),
      })
      .strict(),
    req.body,
  );
  const draft = await CvDraft.findOne({ owner: req.user._id, __v: data.revision });
  assert(draft, 409, 'Save or reload the current CV draft before requesting feedback.');
  const result = await reviewCv(validate(cvSchema, draft.data), data);
  const review = await CvReview.create({
    owner: req.user._id,
    draftRevision: data.revision,
    language: data.language,
    ...result,
    expiresAt: new Date(Date.now() + 90 * 86400000),
  });
  res.status(201).json({ review });
});
cvRouter.get('/reviews', async (req, res) =>
  res.json({
    reviews: await CvReview.find({ owner: req.user._id }).sort({ createdAt: -1 }).limit(10).lean(),
  }),
);
cvRouter.delete('/reviews/:id', async (req, res) => {
  const result = await CvReview.deleteOne({ _id: validId(req.params.id), owner: req.user._id });
  assert(result.deletedCount, 404, 'Review not found.');
  res.json({ message: 'CV review removed.' });
});
