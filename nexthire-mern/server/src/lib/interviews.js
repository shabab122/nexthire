import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Interview, ScheduleLock } from '../models/Interview.js';
import { Application } from '../models/Application.js';
import { Job } from '../models/Job.js';
import { canManageJob } from './companies.js';
import { assert } from './errors.js';
import { safeUrl } from './validation.js';
import { notifyUsers, hiringRecipients } from './notifications.js';

export const liveInterviewStates = ['invited', 'accepted', 'reschedule_requested'];
const timezone = z
  .string()
  .max(80)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat('en', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, 'Use a valid IANA timezone.');
export const interviewSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    startAt: z.iso.datetime({ offset: true }),
    duration: z.number().int().min(15).max(240),
    timezone,
    mode: z.enum(['video', 'phone', 'in_person']),
    location: z.string().trim().max(500).default(''),
    meetingUrl: safeUrl.default(''),
    instructions: z.string().trim().max(1500).default(''),
  })
  .strict()
  .refine((v) => (v.mode === 'video' ? Boolean(v.meetingUrl) : Boolean(v.location)), {
    message: 'Add a HTTPS meeting link for video or a location/phone instruction.',
  });
export const proposalSchema = z
  .object({
    startAt: z.iso.datetime({ offset: true }),
    timezone,
    note: z.string().trim().min(5).max(1500),
  })
  .strict();
export function scheduleValues(data) {
  const startAt = new Date(data.startAt);
  assert(
    startAt.getTime() >= Date.now() + 5 * 60000,
    400,
    'Choose a time at least five minutes in the future.',
  );
  assert(
    startAt.getTime() <= Date.now() + 366 * 86400000,
    400,
    'Schedule interviews within the next year.',
  );
  return {
    ...data,
    startAt,
    endAt: new Date(startAt.getTime() + data.duration * 60000),
    reminderAt: new Date(Math.max(Date.now(), startAt.getTime() - 3600000)),
  };
}
export async function withScheduleLock(task) {
  const token = randomUUID(),
    id = 'interview-scheduling';
  try {
    await ScheduleLock.findOneAndUpdate(
      { _id: id, leaseUntil: { $lte: new Date() } },
      { $set: { token, leaseUntil: new Date(Date.now() + 120000) } },
      { upsert: true, returnDocument: 'after' },
    );
  } catch (error) {
    if (error.code === 11000)
      assert(false, 409, 'Another interview is being scheduled. Please retry in a moment.');
    throw error;
  }
  try {
    return await task();
  } finally {
    await ScheduleLock.updateOne({ _id: id, token }, { $set: { leaseUntil: new Date(0) } });
  }
}
export async function noOverlap(candidate, organizer, startAt, endAt, except) {
  const conflict = await Interview.exists({
    ...(except ? { _id: { $ne: except } } : {}),
    status: { $in: liveInterviewStates },
    startAt: { $lt: endAt },
    endAt: { $gt: startAt },
    $or: [{ candidate }, { organizer }],
  });
  assert(
    !conflict,
    409,
    'This time overlaps another interview for a participant. Choose another time.',
  );
}
export async function interviewAccess(id, user) {
  const interview = await Interview.findById(id);
  assert(interview, 404, 'Interview not found.');
  const job = await Job.findById(interview.job);
  const own = user.role === 'candidate' && String(interview.candidate) === String(user._id);
  const manages = job && (await canManageJob(user, job));
  assert(own || manages, 403, 'You do not have access to this interview.');
  return { interview, job, own, manages };
}
export const interviewEvent = (action, actor, note = '', schedule = {}) => ({
  action,
  actor,
  note,
  at: new Date(),
  startAt: schedule.startAt,
  endAt: schedule.endAt,
});
export async function interviewView(id, user) {
  const item = await Interview.findById(id)
    .populate('job', 'title company')
    .populate('candidate', 'name email avatarFile')
    .populate('organizer', 'name avatarFile')
    .populate('history.actor', 'name role')
    .lean();
  if (!item) return null;
  const { reminderRevision, reminderAt, __v, ...view } = item;
  return { ...view, canManage: user.role !== 'candidate' };
}
export async function notifyInterview(interview, job, actor, action) {
  const recipients = [...(await hiringRecipients(job)), interview.candidate];
  const formatted = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: interview.timezone,
  }).format(interview.startAt);
  await notifyUsers(recipients, {
    eventKey: 'interview:' + interview._id + ':' + interview.revision + ':' + action,
    group: 'interviews',
    title: 'Interview ' + action.replaceAll('_', ' '),
    message:
      actor.name +
      ' updated ' +
      interview.title +
      ' for ' +
      job.title +
      ': ' +
      formatted +
      ' (' +
      interview.timezone +
      ').',
    actionUrl: '/dashboard/interviews?interview=' + interview._id,
    context: { interview: interview._id, interviewRevision: interview.revision },
  });
}
export async function queueInterviewReminders({ now = new Date(), limit = 50 } = {}) {
  const due = await Interview.find({
    status: { $in: liveInterviewStates },
    startAt: { $gt: now },
    reminderAt: { $lte: now },
    $expr: { $ne: ['$revision', '$reminderRevision'] },
  }).limit(limit);
  let queued = 0;
  for (const interview of due) {
    const job = await Job.findById(interview.job);
    const application = await Application.findById(interview.application).select('status');
    if (
      !job ||
      !application ||
      !['submitted', 'reviewing', 'shortlisted'].includes(application.status)
    )
      continue;
    await notifyUsers(
      [...(await hiringRecipients(job)), interview.candidate],
      {
        eventKey: 'interview:' + interview._id + ':' + interview.revision + ':reminder',
        group: 'interviews',
        title: 'Your interview is coming up',
        message:
          interview.title +
          ' for ' +
          job.title +
          ' starts at ' +
          interview.startAt.toISOString() +
          '. Open the invitation for your local time and joining details.',
        actionUrl: '/dashboard/interviews?interview=' + interview._id,
        context: {
          interview: interview._id,
          interviewRevision: interview.revision,
          reminder: true,
        },
      },
      { strict: true },
    );
    await Interview.updateOne(
      { _id: interview._id, revision: interview.revision, status: { $in: liveInterviewStates } },
      { $set: { reminderRevision: interview.revision } },
    );
    queued++;
  }
  return queued;
}

// Application history remains authoritative when an active hiring process ends.
export async function cancelApplicationInterviews(applicationId, actor) {
  const interviews = await Interview.find({
    application: applicationId,
    status: { $in: liveInterviewStates },
    endAt: { $gte: new Date() },
  });
  for (const interview of interviews) {
    const updated = await Interview.findOneAndUpdate(
      { _id: interview._id, revision: interview.revision, status: { $in: liveInterviewStates } },
      {
        $set: { status: 'cancelled' },
        $inc: { revision: 1 },
        $push: {
          history: interviewEvent(
            'cancelled',
            actor._id,
            'The application has reached its final stage.',
          ),
        },
      },
      { returnDocument: 'after' },
    );
    if (updated) {
      const job = await Job.findById(interview.job);
      if (job) await notifyInterview(updated, job, actor, 'cancelled');
    }
  }
}

export async function reconcileInterviewApplications({ limit = 30 } = {}) {
  const stale = await Interview.aggregate([
    { $match: { status: { $in: liveInterviewStates }, endAt: { $gte: new Date() } } },
    {
      $lookup: {
        from: 'applications',
        localField: 'application',
        foreignField: '_id',
        as: 'process',
      },
    },
    { $unwind: '$process' },
    { $match: { 'process.status': { $in: ['rejected', 'hired', 'withdrawn'] } } },
    { $group: { _id: '$application' } },
    { $limit: limit },
  ]);
  for (const item of stale) {
    const application = await Application.findById(item._id);
    await cancelApplicationInterviews(item._id, {
      _id: null,
      name: 'NextHire',
    });
  }
  return stale.length;
}
