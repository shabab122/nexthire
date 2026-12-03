import { Router } from 'express';
import { z } from 'zod';
import { Application } from '../models/Application.js';
import { Job, isJobOpen } from '../models/Job.js';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validId, applicationSchema } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import { canManageJob } from '../lib/companies.js';
import { fileCollection } from '../lib/files.js';
import { applicationView, recruiterTransitions, statusEvent } from '../lib/application-workflow.js';
import { notifyUsers, hiringRecipients } from '../lib/notifications.js';
import { cancelApplicationInterviews } from '../lib/interviews.js';

export const applicationsRouter = Router();
applicationsRouter.use(requireAuth);
applicationsRouter.get('/job/:jobId', requireRole('candidate'), async (req, res) => {
  const application = await Application.findOne({
    job: validId(req.params.jobId),
    candidate: req.user._id,
  })
    .populate('history.actor', 'name role')
    .lean();
  res.json({ application: application ? applicationView(application) : null });
});
applicationsRouter.get(
  '/:id/candidate-profile',
  requireRole(['recruiter', 'admin']),
  async (req, res) => {
    const application = await Application.findById(validId(req.params.id))
      .populate('history.actor', 'name role')
      .lean();
    assert(application, 404, 'Application not found.');
    const job = await Job.findById(application.job);
    assert(
      job && (await canManageJob(req.user, job)),
      403,
      'You do not have access to this applicant.',
    );
    const candidate = await User.findById(application.candidate)
      .select('name email headline company location bio website skills avatarFile candidateProfile')
      .lean();
    assert(candidate, 404, 'Candidate profile is unavailable.');
    res.json({ candidate, application: applicationView(application) });
  },
);
applicationsRouter.post('/:jobId', requireRole('candidate'), async (req, res) => {
  const data = validate(applicationSchema, req.body);
  const job = await Job.findById(validId(req.params.jobId));
  assert(job && isJobOpen(job), 409, 'This job is closed or its application deadline has passed.');
  assert(
    !(await Application.exists({ job: job._id, candidate: req.user._id })),
    409,
    'You have already applied to this job.',
  );
  let resumeFile;
  if (data.resumeFileId) {
    assert(
      String(req.user.resumeFile?.fileId || '') === data.resumeFileId,
      400,
      'Choose your current uploaded CV or upload a new one.',
    );
    const file = await fileCollection().findOne({
      _id: req.user.resumeFile.fileId,
      'metadata.owner': req.user._id,
      'metadata.kind': 'resume',
    });
    assert(file, 400, 'This CV is no longer available. Upload it again.');
    resumeFile = {
      fileId: file._id,
      name: file.filename,
      size: file.length,
      mime: 'application/pdf',
    };
  }
  const event = statusEvent(null, 'submitted', req.user._id);
  const application = await Application.create({
    coverLetter: data.coverLetter,
    resumeUrl: resumeFile ? '' : data.resumeUrl,
    resumeFile,
    job: job._id,
    candidate: req.user._id,
    recruiter: job.recruiter,
    history: [event],
  });
  await notifyUsers(await hiringRecipients(job), {
    eventKey: 'application:' + application._id + ':submitted',
    group: 'applications',
    title: 'A new application to review',
    message: req.user.name + ' applied for ' + job.title + ' at ' + job.company + '.',
    actionUrl: '/dashboard/jobs/' + job._id + '/applicants',
  });
  await notifyUsers([req.user._id], {
    eventKey: 'application:' + application._id + ':receipt',
    group: 'applications',
    title: 'Your application is in',
    message: 'Your application for ' + job.title + ' at ' + job.company + ' was submitted.',
    actionUrl: '/dashboard/applications',
  });
  res.status(201).json({
    application: applicationView(application),
    message: 'Application submitted. Track its progress in your dashboard.',
  });
});
applicationsRouter.patch('/:id/status', requireRole(['recruiter', 'admin']), async (req, res) => {
  const { status, note } = validate(
    z.object({
      status: z.enum(['reviewing', 'shortlisted', 'rejected', 'hired']),
      note: z.string().trim().max(1000).default(''),
    }),
    req.body,
  );
  const application = await Application.findById(validId(req.params.id));
  assert(application, 404, 'Application not found.');
  const job = await Job.findById(application.job);
  assert(
    job && (await canManageJob(req.user, job)),
    403,
    'This application belongs to another hiring team.',
  );
  assert(
    recruiterTransitions[application.status]?.includes(status),
    409,
    'This status change is not allowed. Refresh to see the current stage.',
  );
  const event = statusEvent(application.status, status, req.user._id, note);
  const updated = await Application.findOneAndUpdate(
    {
      _id: application._id,
      status: application.status,
    },
    { $set: { status }, $push: { history: event } },
    { returnDocument: 'after' },
  ).populate('history.actor', 'name role');
  assert(updated, 409, 'Another person changed this application. Refresh before trying again.');
  await notifyUsers([application.candidate], {
    eventKey: 'application:' + application._id + ':' + event._id,
    group: 'applications',
    title: 'Your application was updated',
    message: 'Your application for ' + job.title + ' at ' + job.company + ' is now ' + status + '.',
    actionUrl: '/dashboard/applications',
  });
  if (['rejected', 'hired'].includes(status))
    await cancelApplicationInterviews(application._id, req.user).catch(() =>
      console.error('Application saved; interview cleanup will need retry.'),
    );
  res.json({ application: applicationView(updated), message: 'Application status updated.' });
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
    ['submitted', 'reviewing', 'shortlisted'].includes(application.status),
    409,
    'This application can no longer be withdrawn.',
  );
  const event = statusEvent(application.status, 'withdrawn', req.user._id);
  const updated = await Application.findOneAndUpdate(
    {
      _id: application._id,
      candidate: req.user._id,
      status: application.status,
    },
    { $set: { status: 'withdrawn' }, $push: { history: event } },
    { returnDocument: 'after' },
  ).populate('history.actor', 'name role');
  assert(updated, 409, 'This application changed. Refresh to see its latest status.');
  const job = await Job.findById(application.job);
  if (job)
    await notifyUsers(await hiringRecipients(job), {
      eventKey: 'application:' + application._id + ':' + event._id,
      group: 'applications',
      title: 'An application was withdrawn',
      message: req.user.name + ' withdrew their application for ' + job.title + '.',
      actionUrl: '/dashboard/jobs/' + job._id + '/applicants',
    });
  await cancelApplicationInterviews(application._id, req.user).catch(() =>
    console.error('Withdrawal saved; interview cleanup will need retry.'),
  );
  res.json({ application: applicationView(updated), message: 'Application withdrawn.' });
});
