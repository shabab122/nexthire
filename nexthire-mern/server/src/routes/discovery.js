import { Router } from 'express';
import { z } from 'zod';
import { SavedSearch } from '../models/SavedSearch.js';
import { Job, activeJobFilter } from '../models/Job.js';
import { Application } from '../models/Application.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validId, pagination } from '../lib/validation.js';
import { savedCriteriaSchema } from '../lib/job-search.js';
import { assert } from '../lib/errors.js';

export const discoveryRouter = Router();
discoveryRouter.use(requireAuth, requireRole('candidate'));
const searchSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    criteria: savedCriteriaSchema,
    enabled: z.boolean().default(true),
  })
  .strict();
const searchView = (search) => {
  const item = typeof search.toObject === 'function' ? search.toObject() : search;
  const { leaseToken, leaseUntil, nameKey, slot, cursorId, cursorAt, __v, ...view } = item;
  return view;
};
discoveryRouter.get('/saved-searches', async (req, res) => {
  const searches = await SavedSearch.find({ owner: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ searches: searches.map(searchView), limit: 20 });
});
discoveryRouter.post('/saved-searches', async (req, res) => {
  const data = validate(searchSchema, req.body),
    nameKey = data.name.toLowerCase();
  let search;
  for (let attempt = 0; attempt < 21; attempt++) {
    const used = await SavedSearch.find({ owner: req.user._id }).select('slot nameKey').lean();
    assert(
      !used.some((item) => item.nameKey === nameKey),
      409,
      'You already have a saved search with this name.',
    );
    const slot = Array.from({ length: 20 }, (_, i) => i).find(
      (i) => !used.some((item) => item.slot === i),
    );
    assert(
      slot !== undefined,
      409,
      'You can keep up to 20 saved searches. Remove one before adding another.',
    );
    try {
      search = await SavedSearch.create({
        ...data,
        owner: req.user._id,
        nameKey,
        slot,
        cursorAt: new Date(),
      });
      break;
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  assert(search, 409, 'Another search was saved at the same time. Please retry.');
  res.status(201).json({
    search: searchView(search),
    message: 'Search saved. Alerts start with newly published matches.',
  });
});
discoveryRouter.put('/saved-searches/:id', async (req, res) => {
  const revision = validate(z.number().int().min(0), req.body?.revision);
  const { revision: ignored, ...body } = req.body || {};
  const data = validate(searchSchema, body);
  const search = await SavedSearch.findOneAndUpdate(
    { _id: validId(req.params.id), owner: req.user._id, revision },
    {
      $set: {
        ...data,
        nameKey: data.name.toLowerCase(),
        cursorAt: new Date(),
        cursorId: null,
        lastCheckedAt: null,
        leaseUntil: new Date(0),
      },
      $unset: { leaseToken: 1 },
      $inc: { revision: 1 },
    },
    { returnDocument: 'after', runValidators: true },
  );
  assert(search, 409, 'This saved search is unavailable or changed. Refresh before editing.');
  res.json({
    search: searchView(search),
    message: 'Search updated. Alerts start with matches published after this change.',
  });
});
discoveryRouter.delete('/saved-searches/:id', async (req, res) => {
  const result = await SavedSearch.deleteOne({ _id: validId(req.params.id), owner: req.user._id });
  assert(result.deletedCount, 404, 'Saved search not found.');
  res.json({ message: 'Saved search removed and future alerts stopped.' });
});
discoveryRouter.get('/recommendations', async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 9);
  const skills = [
    ...new Set(
      [
        ...req.user.skills,
        ...req.user.candidateProfile.projects.flatMap((project) => project.technologies || []),
      ]
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 100);
  const location = (req.user.location || '').split(',')[0].trim().toLowerCase();
  const applied = await Application.distinct('job', { candidate: req.user._id });
  const pipeline = [
    { $match: { ...activeJobFilter(), _id: { $nin: applied } } },
    {
      $set: {
        matchedSkills: {
          $setUnion: [
            {
              $filter: {
                input: { $ifNull: ['$skills', []] },
                as: 'skill',
                cond: { $in: [{ $toLower: { $trim: { input: '$$skill' } } }, skills] },
              },
            },
            [],
          ],
        },
        locationMatch: location
          ? { $gte: [{ $indexOfCP: [{ $toLower: '$location' }, location] }, 0] }
          : false,
      },
    },
    { $set: { matchCount: { $size: '$matchedSkills' } } },
    ...(skills.length ? [{ $match: { matchCount: { $gt: 0 } } }] : []),
    {
      $set: {
        recommendationScore: {
          $add: [
            { $multiply: ['$matchCount', 20] },
            {
              $multiply: [
                {
                  $divide: ['$matchCount', { $max: [1, { $size: { $ifNull: ['$skills', []] } }] }],
                },
                20,
              ],
            },
            { $cond: ['$locationMatch', 5, 0] },
          ],
        },
      },
    },
    { $sort: { recommendationScore: -1, createdAt: -1, _id: -1 } },
    {
      $facet: {
        jobs: [
          { $skip: skip },
          { $limit: limit },
          { $project: { recommendationScore: 0, demoSeedKey: 0 } },
        ],
        total: [{ $count: 'count' }],
      },
    },
  ];
  const [result] = await Job.aggregate(pipeline);
  const total = result.total[0]?.count || 0;
  res.json({
    jobs: result.jobs,
    personalized: Boolean(skills.length || location),
    hasSkillSignals: Boolean(skills.length),
    basis: 'Profile skills, project technologies and location; already-applied jobs are excluded.',
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
