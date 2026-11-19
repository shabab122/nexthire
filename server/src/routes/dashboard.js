import { Router } from 'express';
import { Job } from '../models/Job.js';
import { Application } from '../models/Application.js';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { pagination } from '../lib/validation.js';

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
      Job.countDocuments({ _id: { $in: req.user.savedJobs }, status: { $ne: 'deleted' } }),
    ]);
    return res.json({ stats: { totalApplications, activeApplications, shortlisted, savedCount } });
  }
  const [totalJobs, openJobs, totalApplications, shortlisted] = await Promise.all([
    Job.countDocuments({ recruiter: req.user._id, status: { $ne: 'deleted' } }),
    Job.countDocuments({
      recruiter: req.user._id,
      status: 'open',
      deadline: { $gte: new Date(new Date().toISOString().slice(0, 10)) },
    }),
    Application.countDocuments({ recruiter: req.user._id }),
    Application.countDocuments({ recruiter: req.user._id, status: 'shortlisted' }),
  ]);
  res.json({ stats: { totalJobs, openJobs, totalApplications, shortlisted } });
});
dashboardRouter.get('/applications', requireRole('candidate'), async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 10);
  const filter = { candidate: req.user._id };
  const [applications, total] = await Promise.all([
    Application.find(filter).populate('job').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Application.countDocuments(filter),
  ]);
  res.json({ applications, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
dashboardRouter.get('/jobs', requireRole('recruiter'), async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 10);
  const filter = { recruiter: req.user._id, status: { $ne: 'deleted' } };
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
  const filter = { _id: { $in: req.user.savedJobs }, status: { $ne: 'deleted' } };
  const [jobs, total] = await Promise.all([
    Job.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Job.countDocuments(filter),
  ]);
  res.json({ jobs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
