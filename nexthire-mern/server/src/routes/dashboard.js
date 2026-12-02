import { Router } from 'express';
import { Job, activeJobFilter } from '../models/Job.js';
import { Application } from '../models/Application.js';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { pagination } from '../lib/validation.js';
import { jobAccessFilter } from '../lib/companies.js';
import { applicationView } from '../lib/application-workflow.js';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);
dashboardRouter.get('/summary', async (req, res) => {
  if (req.user.role === 'candidate') {
    const [totalApplications, activeApplications, shortlisted, savedCount] = await Promise.all([
      Application.countDocuments({ candidate: req.user._id }),
      Application.countDocuments({
        candidate: req.user._id,
        status: { $in: ['submitted', 'reviewing', 'shortlisted'] },
      }),
      Application.countDocuments({ candidate: req.user._id, status: 'shortlisted' }),
      Job.countDocuments({
        _id: { $in: req.user.savedJobs },
        status: { $ne: 'deleted' },
        moderationStatus: { $nin: ['hidden', 'rejected', 'pending'] },
      }),
    ]);
    return res.json({ stats: { totalApplications, activeApplications, shortlisted, savedCount } });
  }
  const access = await jobAccessFilter(req.user);
  const jobIds = await Job.distinct('_id', access);
  const [totalJobs, openJobs, totalApplications, shortlisted] = await Promise.all([
    Job.countDocuments({ ...access, status: { $ne: 'deleted' } }),
    Job.countDocuments({ ...access, ...activeJobFilter() }),
    Application.countDocuments({ job: { $in: jobIds } }),
    Application.countDocuments({ job: { $in: jobIds }, status: 'shortlisted' }),
  ]);
  res.json({ stats: { totalJobs, openJobs, totalApplications, shortlisted } });
});
dashboardRouter.get('/applications', requireRole('candidate'), async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 10);
  const filter = { candidate: req.user._id };
  const [applications, total] = await Promise.all([
    Application.find(filter)
      .populate('job')
      .populate('history.actor', 'name role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Application.countDocuments(filter),
  ]);
  res.json({
    applications: applications.map(applicationView),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
dashboardRouter.get('/jobs', requireRole('recruiter'), async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 10);
  const filter = { ...(await jobAccessFilter(req.user)), status: { $ne: 'deleted' } };
  const [jobs, total] = await Promise.all([
    Job.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Job.countDocuments(filter),
  ]);
  const counts = jobs.length
    ? await Application.aggregate([
        { $match: { job: { $in: jobs.map((job) => job._id) } } },
        { $group: { _id: '$job', count: { $sum: 1 } } },
      ])
    : [];
  res.json({
    jobs: jobs.map((job) => ({
      ...job,
      applicantsCount: counts.find((row) => row._id.equals(job._id))?.count || 0,
    })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
dashboardRouter.get('/saved', requireRole('candidate'), async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 9);
  const filter = {
    _id: { $in: req.user.savedJobs },
    status: { $ne: 'deleted' },
    moderationStatus: { $nin: ['hidden', 'rejected', 'pending'] },
  };
  const [jobs, total] = await Promise.all([
    Job.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Job.countDocuments(filter),
  ]);
  res.json({ jobs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
