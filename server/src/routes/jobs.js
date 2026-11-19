import { Router } from 'express';
import { z } from 'zod';
import { Job, activeJobFilter, isJobOpen } from '../models/Job.js';
import { User } from '../models/User.js';
import { Application } from '../models/Application.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  validate,
  validId,
  jobSchema,
  pagination,
  queryText,
  categories,
  jobTypes,
  workModes,
  experienceLevels,
} from '../lib/validation.js';
import { assert, escapeRegex } from '../lib/errors.js';

export const jobsRouter = Router();
jobsRouter.get('/meta', async (_req, res) => {
  const filter = activeJobFilter();
  const [totalJobs, companies, peopleCount, grouped] = await Promise.all([
    Job.countDocuments(filter),
    Job.distinct('company', filter),
    User.countDocuments({ discoverable: true }),
    Job.aggregate([{ $match: filter }, { $group: { _id: '$category', count: { $sum: 1 } } }]),
  ]);
  res.json({
    totalJobs,
    companiesCount: companies.length,
    peopleCount,
    categories: categories.map((name) => ({
      name,
      count: grouped.find((item) => item._id === name)?.count || 0,
    })),
    jobTypes,
    workModes,
    experienceLevels,
  });
});
jobsRouter.get('/', async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const filter = activeJobFilter();
  const q = queryText(req.query.q),
    location = queryText(req.query.location);
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: pattern }, { company: pattern }, { skills: pattern }];
  }
  if (location) filter.location = new RegExp(escapeRegex(location), 'i');
  for (const [field, choices] of Object.entries({
    category: categories,
    type: jobTypes,
    workMode: workModes,
    experience: experienceLevels,
  })) {
    if (req.query[field]) filter[field] = validate(z.enum(choices), req.query[field]);
  }
  if (req.query.featured !== undefined)
    filter.featured = validate(z.enum(['true', 'false']), req.query.featured) === 'true';
  const sort = validate(z.enum(['newest', 'deadline', 'salary']).default('newest'), req.query.sort);
  const sorting =
    sort === 'salary'
      ? { salaryMax: -1, _id: -1 }
      : sort === 'deadline'
        ? { deadline: 1, _id: -1 }
        : { createdAt: -1, _id: -1 };
  // A salary sort compares different currencies only when a currency is explicitly chosen.
  if (req.query.currency)
    filter.currency = validate(z.enum(['BDT', 'USD', 'EUR', 'GBP']), req.query.currency);
  if (sort === 'salary') {
    assert(filter.currency, 400, 'Select a currency before sorting by salary.');
    filter.salaryPeriod = validate(
      z.enum(['month', 'year']).default('month'),
      req.query.salaryPeriod,
    );
  }
  const [jobs, total] = await Promise.all([
    Job.find(filter).sort(sorting).skip(skip).limit(limit).lean(),
    Job.countDocuments(filter),
  ]);
  res.json({ jobs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
jobsRouter.get('/:id', async (req, res) => {
  const job = await Job.findOne({ _id: validId(req.params.id), status: { $ne: 'deleted' } }).lean();
  assert(job, 404, 'This job could not be found. It may have been removed.');
  res.json({ job: { ...job, isOpen: isJobOpen(job) } });
});
jobsRouter.post('/', requireAuth, requireRole('recruiter'), async (req, res) => {
  const data = validate(jobSchema, req.body);
  const job = await Job.create({ ...data, recruiter: req.user._id, featured: false });
  res.status(201).json({ job, message: 'Your job is now published.' });
});
jobsRouter.put('/:id', requireAuth, requireRole('recruiter'), async (req, res) => {
  const job = await Job.findOne({ _id: validId(req.params.id), status: { $ne: 'deleted' } });
  assert(job, 404, 'Job not found.');
  assert(job.recruiter.equals(req.user._id), 403, 'You can only edit your own job posts.');
  const data = validate(jobSchema, req.body);
  const updated = await Job.findOneAndUpdate(
    { _id: job._id, recruiter: req.user._id, status: { $ne: 'deleted' } },
    { $set: data },
    { returnDocument: 'after', runValidators: true },
  );
  assert(updated, 409, 'This job has been removed. Refresh your dashboard.');
  res.json({ job: updated, message: 'Job changes saved.' });
});
jobsRouter.delete('/:id', requireAuth, requireRole('recruiter'), async (req, res) => {
  const job = await Job.findOne({ _id: validId(req.params.id), status: { $ne: 'deleted' } });
  assert(job, 404, 'Job not found.');
  assert(job.recruiter.equals(req.user._id), 403, 'You can only delete your own job posts.');
  // Retain the record so existing candidates never lose their application history.
  job.status = 'deleted';
  await job.save();
  res.json({ message: 'Job removed from listings. Existing applications are retained.' });
});
jobsRouter.post('/:id/save', requireAuth, requireRole('candidate'), async (req, res) => {
  const id = validId(req.params.id);
  assert(
    await Job.exists({ _id: id, ...activeJobFilter() }),
    404,
    'This job is no longer available.',
  );
  await User.updateOne({ _id: req.user._id }, { $addToSet: { savedJobs: id } });
  res.json({ message: 'Job saved.' });
});
jobsRouter.delete('/:id/save', requireAuth, requireRole('candidate'), async (req, res) => {
  const id = validId(req.params.id);
  await User.updateOne({ _id: req.user._id }, { $pull: { savedJobs: id } });
  res.json({ message: 'Job removed from saved jobs.' });
});
jobsRouter.get('/:id/applicants', requireAuth, requireRole('recruiter'), async (req, res) => {
  const job = await Job.findById(validId(req.params.id));
  assert(job, 404, 'Job not found.');
  assert(
    job.recruiter.equals(req.user._id),
    403,
    'You can only view applicants for your own jobs.',
  );
  const { page, limit, skip } = pagination(req.query, 20);
  const filter = { job: job._id };
  const [applications, total] = await Promise.all([
    Application.find(filter)
      .populate('candidate', 'name email headline location skills')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Application.countDocuments(filter),
  ]);
  res.json({
    job,
    applications,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
