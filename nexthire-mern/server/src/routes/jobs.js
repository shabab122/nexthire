import { Router } from 'express';
import { z } from 'zod';
import { Job, activeJobFilter, isJobOpen } from '../models/Job.js';
import { User } from '../models/User.js';
import { Application } from '../models/Application.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { Company } from '../models/Company.js';
import { JobReport } from '../models/JobReport.js';
import { canManageJob, myCompanies, requireCompanyMember } from '../lib/companies.js';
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
import { applicationView, applicationStatuses } from '../lib/application-workflow.js';

export const jobsRouter = Router();
jobsRouter.get('/meta', async (_req, res) => {
  const filter = activeJobFilter();
  const [totalJobs, companies, peopleCount, grouped] = await Promise.all([
    Job.countDocuments(filter),
    Job.distinct('company', filter),
    User.countDocuments({
      discoverable: true,
      status: { $ne: 'suspended' },
      role: { $in: ['candidate', 'recruiter'] },
    }),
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
jobsRouter.get('/:id', optionalAuth, async (req, res) => {
  const job = await Job.findOne({ _id: validId(req.params.id), status: { $ne: 'deleted' } }).lean();
  assert(job, 404, 'This job could not be found. It may have been removed.');
  if (['pending', 'rejected', 'hidden'].includes(job.moderationStatus))
    assert(
      req.user && (await canManageJob(req.user, job)),
      404,
      'This job is not available publicly.',
    );
  const companyProfile = job.companyId
    ? await Company.findById(job.companyId)
        .select('name slug logoUrl tagline location website industry size')
        .lean()
    : null;
  const recruiter = await User.findById(job.recruiter).select('recruiterVerification.status');
  res.json({
    job: {
      ...job,
      companyProfile,
      canManage: Boolean(req.user && (await canManageJob(req.user, job))),
      recruiterVerified: recruiter?.recruiterVerification?.status === 'verified',
      isOpen: isJobOpen(job),
    },
  });
});
jobsRouter.post('/', requireAuth, requireRole('recruiter'), async (req, res) => {
  const data = validate(jobSchema, req.body);
  const company = data.companyId
    ? await requireCompanyMember(data.companyId, req.user)
    : (await myCompanies(req.user))[0];
  const approved = req.user.recruiterVerification.status === 'verified';
  const job = await Job.create({
    ...data,
    companyId: company._id,
    company: company.name,
    recruiter: req.user._id,
    featured: false,
    moderationStatus: approved ? 'approved' : 'pending',
  });
  res.status(201).json({
    job,
    message: approved
      ? 'Your job is now published.'
      : 'Job submitted for admin review. Verify your recruiter account to publish directly.',
  });
});
jobsRouter.put('/:id', requireAuth, requireRole(['recruiter', 'admin']), async (req, res) => {
  const job = await Job.findOne({ _id: validId(req.params.id), status: { $ne: 'deleted' } });
  assert(job, 404, 'Job not found.');
  assert(await canManageJob(req.user, job), 403, 'You do not have access to manage this job.');
  const data = validate(jobSchema, req.body);
  assert(
    !data.companyId || data.companyId === String(job.companyId),
    400,
    'Jobs cannot be moved between companies.',
  );
  const company = job.companyId ? await Company.findById(job.companyId) : null;
  if (company) data.company = company.name;
  delete data.companyId;
  if (req.user.role !== 'admin' && job.moderationStatus !== 'hidden') {
    const author = await User.findById(job.recruiter).select('recruiterVerification.status');
    data.moderationStatus =
      author?.recruiterVerification?.status === 'verified' ? 'approved' : 'pending';
    data.moderationNote = '';
  }
  const updated = await Job.findOneAndUpdate(
    { _id: job._id, status: { $ne: 'deleted' } },
    { $set: data },
    { returnDocument: 'after', runValidators: true },
  );
  assert(updated, 409, 'This job has been removed. Refresh your dashboard.');
  res.json({ job: updated, message: 'Job changes saved.' });
});
jobsRouter.delete('/:id', requireAuth, requireRole(['recruiter', 'admin']), async (req, res) => {
  const job = await Job.findOne({ _id: validId(req.params.id), status: { $ne: 'deleted' } });
  assert(job, 404, 'Job not found.');
  assert(await canManageJob(req.user, job), 403, 'You do not have access to manage this job.');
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
jobsRouter.get(
  '/:id/applicants',
  requireAuth,
  requireRole(['recruiter', 'admin']),
  async (req, res) => {
    const job = await Job.findById(validId(req.params.id));
    assert(job, 404, 'Job not found.');
    assert(await canManageJob(req.user, job), 403, 'You do not have access to this hiring team.');
    const { page, limit, skip } = pagination(req.query, 20);
    const filter = { job: job._id };
    if (req.query.status) filter.status = validate(z.enum(applicationStatuses), req.query.status);
    const q = queryText(req.query.q);
    const skillsText = queryText(req.query.skills, 220);
    const skills = skillsText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    assert(
      skills.length <= 5 && skills.every((skill) => skill.length <= 40),
      400,
      'Use up to five skills, at most 40 characters each.',
    );
    if (q || skills.length) {
      const candidateIds = await Application.distinct('candidate', { job: job._id });
      const personFilter = { _id: { $in: candidateIds } };
      if (q) {
        const pattern = new RegExp(escapeRegex(q), 'i');
        personFilter.$or = [{ name: pattern }, { email: pattern }, { headline: pattern }];
      }
      if (skills.length)
        personFilter.skills = {
          $all: skills.map((skill) => new RegExp('^' + escapeRegex(skill) + '$', 'i')),
        };
      filter.candidate = { $in: await User.distinct('_id', personFilter) };
    }
    const sort = validate(z.enum(['newest', 'oldest']).default('newest'), req.query.sort);
    const [applications, total, allTotal, counts] = await Promise.all([
      Application.find(filter)
        .populate('candidate', 'name email headline location skills avatarFile')
        .populate('history.actor', 'name role')
        .sort({ createdAt: sort === 'oldest' ? 1 : -1, _id: sort === 'oldest' ? 1 : -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Application.countDocuments(filter),
      Application.countDocuments({ job: job._id }),
      Application.aggregate([
        { $match: { job: job._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);
    res.json({
      job,
      applications: applications.map(applicationView),
      allTotal,
      statusCounts: Object.fromEntries(counts.map((item) => [item._id, item.count])),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  },
);
jobsRouter.post('/:id/report', requireAuth, async (req, res) => {
  const job = await Job.findOne({ _id: validId(req.params.id), status: { $ne: 'deleted' } });
  assert(
    job && !['hidden', 'rejected', 'pending'].includes(job.moderationStatus),
    404,
    'Job not found.',
  );
  assert(
    req.user.role !== 'admin' && String(job.recruiter) !== String(req.user._id),
    403,
    'You cannot report your own job or report as an administrator.',
  );
  const data = validate(
    z.object({
      reason: z.enum(['scam', 'misleading', 'discrimination', 'other']),
      details: z.string().trim().min(20).max(2000),
    }),
    req.body,
  );
  await JobReport.create({ ...data, job: job._id, reporter: req.user._id });
  res.status(201).json({
    message:
      'Report received. Our administrators will review it. Your identity is not shared with the recruiter.',
  });
});
jobsRouter.get('/:id/report', requireAuth, async (req, res) => {
  const report = await JobReport.findOne({ job: validId(req.params.id), reporter: req.user._id })
    .select('reason details status createdAt adminNote')
    .lean();
  res.json({ report });
});
