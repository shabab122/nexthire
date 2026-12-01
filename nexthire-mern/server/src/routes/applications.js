import { Router } from 'express';
import { z } from 'zod';
import { Application } from '../models/Application.js';
import { Job, isJobOpen } from '../models/Job.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validId, applicationSchema } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import { canManageJob } from '../lib/companies.js';

export const applicationsRouter = Router();
applicationsRouter.use(requireAuth);
applicationsRouter.get('/job/:jobId', requireRole('candidate'), async (req, res) => {
  const application = await Application.findOne({
    job: validId(req.params.jobId),
    candidate: req.user._id,
  }).lean();
  res.json({ application });
});
applicationsRouter.post('/:jobId', requireRole('candidate'), async (req, res) => {
  const data = validate(applicationSchema, req.body);
  const job = await Job.findById(validId(req.params.jobId));
  assert(job && isJobOpen(job), 409, 'This job is closed or its application deadline has passed.');
  assert(
    !(await Application.exists({ job: job._id, candidate: req.user._id })),
    409,
    'You have already applied to this job.',
  );
  const application = await Application.create({
    ...data,
    job: job._id,
    candidate: req.user._id,
    recruiter: job.recruiter,
  });
  res
    .status(201)
    .json({ application, message: 'Application submitted. Track its progress in your dashboard.' });
});
applicationsRouter.patch('/:id/status', requireRole(['recruiter', 'admin']), async (req, res) => {
  const { status } = validate(
    z.object({ status: z.enum(['reviewing', 'shortlisted', 'rejected', 'hired']) }),
    req.body,
  );
  const application = await Application.findById(validId(req.params.id));
  assert(application, 404, 'Application not found.');
  const job = await Job.findById(application.job);
  assert(
    job && (await canManageJob(req.user, job)),
    403,
    'This application belongs to another recruiter.',
  );
  assert(application.status !== 'withdrawn', 409, 'This application has been withdrawn.');
  const updated = await Application.findOneAndUpdate(
    { _id: application._id, recruiter: req.user._id, status: { $ne: 'withdrawn' } },
    { $set: { status } },
    { returnDocument: 'after' },
  );
  assert(updated, 409, 'This application has been withdrawn. Refresh to see its latest status.');
  res.json({ application: updated, message: 'Application status updated.' });
});
applicationsRouter.patch('/:id/withdraw', requireRole('candidate'), async (req, res) => {
  const application = await Application.findById(validId(req.params.id));
  assert(application, 404, 'Application not found.');
  assert(
    application.candidate.equals(req.user._id),
    403,
    'You can only withdraw your own applications.',
  );
  assert(
    !['withdrawn', 'hired', 'rejected'].includes(application.status),
    409,
    'This application can no longer be withdrawn.',
  );
  const updated = await Application.findOneAndUpdate(
    {
      _id: application._id,
      candidate: req.user._id,
      status: { $in: ['submitted', 'reviewing', 'shortlisted'] },
    },
    { $set: { status: 'withdrawn' } },
    { returnDocument: 'after' },
  );
  assert(
    updated,
    409,
    'This application can no longer be withdrawn. Refresh to see its latest status.',
  );
  res.json({ application: updated, message: 'Application withdrawn.' });
});
