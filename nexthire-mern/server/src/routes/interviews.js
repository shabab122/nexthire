import { Router } from 'express';
import { z } from 'zod';
import { Interview } from '../models/Interview.js';
import { Job } from '../models/Job.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { applicationAccess } from '../lib/hiring-access.js';
import { jobAccessFilter } from '../lib/companies.js';
import { validate, validId, pagination } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import {
  interviewSchema,
  proposalSchema,
  scheduleValues,
  withScheduleLock,
  noOverlap,
  interviewAccess,
  interviewEvent,
  interviewView,
  notifyInterview,
  liveInterviewStates,
} from '../lib/interviews.js';

export const interviewsRouter = Router();
interviewsRouter.use(requireAuth);
interviewsRouter.get('/', async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 12);
  const filter =
    req.user.role === 'candidate'
      ? { candidate: req.user._id }
      : { job: { $in: await Job.distinct('_id', await jobAccessFilter(req.user)) } };
  const scope = validate(z.enum(['upcoming', 'past', 'all']).default('upcoming'), req.query.scope);
  if (scope === 'upcoming')
    Object.assign(filter, { endAt: { $gte: new Date() }, status: { $in: liveInterviewStates } });
  if (scope === 'past')
    filter.$or = [
      { endAt: { $lt: new Date() } },
      { status: { $in: ['cancelled', 'declined', 'completed'] } },
    ];
  if (req.query.application) {
    await applicationAccess(req.query.application, req.user);
    filter.application = req.query.application;
  }
  const [items, total] = await Promise.all([
    Interview.find(filter)
      .sort({ startAt: scope === 'past' ? -1 : 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .select('_id'),
    Interview.countDocuments(filter),
  ]);
  const interviews = await Promise.all(items.map((item) => interviewView(item._id, req.user)));
  res.json({ interviews, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
interviewsRouter.get('/:id', async (req, res) => {
  await interviewAccess(validId(req.params.id), req.user);
  res.json({ interview: await interviewView(req.params.id, req.user) });
});
interviewsRouter.post('/', requireRole('recruiter'), async (req, res) => {
  const applicationId = validId(req.body?.applicationId);
  const { applicationId: ignored, ...body } = req.body || {};
  const data = validate(interviewSchema, body);
  const { application, job } = await applicationAccess(applicationId, req.user, {
    hiringOnly: true,
  });
  assert(
    ['submitted', 'reviewing', 'shortlisted'].includes(application.status) &&
      job.status !== 'deleted',
    409,
    'Schedule interviews for an active application.',
  );
  const schedule = scheduleValues(data);
  const interview = await withScheduleLock(async () => {
    const current = await applicationAccess(applicationId, req.user, { hiringOnly: true });
    assert(
      ['submitted', 'reviewing', 'shortlisted'].includes(current.application.status),
      409,
      'This application is no longer active.',
    );
    assert(
      (await Interview.countDocuments({ application: application._id })) < 30,
      409,
      'This application already has 30 interview records.',
    );
    await noOverlap(application.candidate, req.user._id, schedule.startAt, schedule.endAt);
    return Interview.create({
      ...schedule,
      application: application._id,
      job: job._id,
      candidate: application.candidate,
      organizer: req.user._id,
      history: [interviewEvent('invited', req.user._id, '', schedule)],
    });
  });
  await notifyInterview(interview, job, req.user, 'invited');
  res.status(201).json({
    interview: await interviewView(interview._id, req.user),
    message: 'Interview invitation sent.',
  });
});
interviewsRouter.patch('/:id/respond', requireRole('candidate'), async (req, res) => {
  const data = validate(
    z
      .object({
        revision: z.number().int().min(0),
        action: z.enum(['accept', 'decline', 'request_reschedule']),
        proposal: proposalSchema.optional(),
        note: z.string().trim().max(1500).default(''),
      })
      .strict(),
    req.body,
  );
  const { interview, job, own } = await interviewAccess(validId(req.params.id), req.user);
  assert(own, 403, 'Only the invited candidate can respond.');
  const { application } = await applicationAccess(String(interview.application), req.user);
  assert(
    ['submitted', 'reviewing', 'shortlisted'].includes(application.status),
    409,
    'This application is no longer active.',
  );
  assert(
    liveInterviewStates.includes(interview.status) && interview.startAt > new Date(),
    409,
    'This invitation can no longer be changed.',
  );
  assert(
    data.action !== 'accept' || interview.status !== 'accepted',
    409,
    'You already accepted this interview.',
  );
  assert(
    data.action !== 'request_reschedule' || interview.status !== 'reschedule_requested',
    409,
    'A time request is already waiting for the hiring team.',
  );
  assert(
    data.action === 'decline' || interview.history.length < 60,
    409,
    'This invitation has reached its change limit. Ask the hiring team to cancel it and create a new invitation.',
  );
  if (data.action === 'request_reschedule') {
    assert(data.proposal, 400, 'Suggest a new time and explain your request.');
    scheduleValues({ ...data.proposal, duration: 15 });
  }
  const status = {
    accept: 'accepted',
    decline: 'declined',
    request_reschedule: 'reschedule_requested',
  }[data.action];
  const updated = await Interview.findOneAndUpdate(
    { _id: interview._id, revision: data.revision, status: interview.status },
    {
      $set: {
        status,
        ...(data.action === 'request_reschedule' ? { proposal: data.proposal } : {}),
        reminderRevision:
          interview.reminderRevision === interview.revision ? data.revision + 1 : -1,
      },
      ...(data.action !== 'request_reschedule' ? { $unset: { proposal: 1 } } : {}),
      $inc: { revision: 1 },
      $push: { history: interviewEvent(status, req.user._id, data.proposal?.note || data.note) },
    },
    { returnDocument: 'after', runValidators: true },
  );
  assert(updated, 409, 'This invitation changed. Refresh before responding.');
  await notifyInterview(updated, job, req.user, status);
  res.json({
    interview: await interviewView(updated._id, req.user),
    message: 'Your interview response was saved.',
  });
});
interviewsRouter.patch('/:id/schedule', requireRole('recruiter'), async (req, res) => {
  const revision = validate(z.number().int().min(0), req.body?.revision);
  const { revision: ignored, ...body } = req.body || {};
  const data = validate(interviewSchema, body);
  const { interview, job, manages } = await interviewAccess(validId(req.params.id), req.user);
  assert(
    manages && liveInterviewStates.includes(interview.status),
    409,
    'Only active invitations can be rescheduled.',
  );
  const { application } = await applicationAccess(String(interview.application), req.user, {
    hiringOnly: true,
  });
  assert(
    ['submitted', 'reviewing', 'shortlisted'].includes(application.status),
    409,
    'This application is no longer active.',
  );
  assert(
    interview.history.length < 60,
    409,
    'This invitation has reached its change limit. Cancel it and create a new invitation.',
  );
  const schedule = scheduleValues(data);
  const updated = await withScheduleLock(async () => {
    await noOverlap(
      interview.candidate,
      req.user._id,
      schedule.startAt,
      schedule.endAt,
      interview._id,
    );
    return Interview.findOneAndUpdate(
      { _id: interview._id, revision, status: { $in: liveInterviewStates } },
      {
        $set: { ...schedule, organizer: req.user._id, status: 'invited', reminderRevision: -1 },
        $unset: { proposal: 1 },
        $inc: { revision: 1 },
        $push: { history: interviewEvent('rescheduled', req.user._id, '', schedule) },
      },
      { returnDocument: 'after', runValidators: true },
    );
  });
  assert(updated, 409, 'This invitation changed. Refresh before rescheduling.');
  await notifyInterview(updated, job, req.user, 'rescheduled');
  res.json({
    interview: await interviewView(updated._id, req.user),
    message: 'New invitation sent. The candidate must accept the revised time.',
  });
});
interviewsRouter.patch('/:id/close', requireRole('recruiter'), async (req, res) => {
  const data = validate(
    z
      .object({
        revision: z.number().int().min(0),
        action: z.enum(['cancel', 'complete']),
        note: z.string().trim().min(3).max(1500),
      })
      .strict(),
    req.body,
  );
  const { interview, job, manages } = await interviewAccess(validId(req.params.id), req.user);
  assert(
    manages && liveInterviewStates.includes(interview.status),
    409,
    'This interview is already closed.',
  );
  assert(
    data.action !== 'complete' ||
      (interview.status === 'accepted' && interview.endAt <= new Date()),
    409,
    'Only an accepted interview that has ended can be completed.',
  );
  const status = data.action === 'cancel' ? 'cancelled' : 'completed';
  const updated = await Interview.findOneAndUpdate(
    { _id: interview._id, revision: data.revision, status: interview.status },
    {
      $set: { status },
      $inc: { revision: 1 },
      $push: { history: interviewEvent(status, req.user._id, data.note) },
    },
    { returnDocument: 'after' },
  );
  assert(updated, 409, 'This invitation changed. Refresh before updating it.');
  await notifyInterview(updated, job, req.user, status);
  res.json({
    interview: await interviewView(updated._id, req.user),
    message: 'Interview ' + status + '.',
  });
});
