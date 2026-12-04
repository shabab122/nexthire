import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { Company } from '../models/Company.js';
import { env } from '../config/env.js';
import { sendMail } from './mail.js';
import { Interview } from '../models/Interview.js';
import { Application } from '../models/Application.js';
import { Conversation } from '../models/Conversation.js';
import { SavedSearch } from '../models/SavedSearch.js';
import { Job, activeJobFilter } from '../models/Job.js';
import { canManageJob } from './companies.js';
import { withWriteLease } from './operation-state.js';
import { recordOperationalError } from './monitoring.js';

export const notificationPreferenceKeys = {
  applications: 'applicationEmails',
  connections: 'connectionEmails',
  interviews: 'interviewEmails',
  messages: 'messageEmails',
  jobs: 'jobAlertEmails',
  billing: 'billingEmails',
};
export async function notificationStillRelevant(notification) {
  const context = notification.context;
  if (context?.billingCompany) {
    const company = await Company.findById(context.billingCompany).select('members');
    if (
      !company?.members.some(
        (member) =>
          String(member.user) === String(notification.recipient) &&
          ['owner', 'manager'].includes(member.role),
      )
    )
      return false;
  }
  if (context?.interview) {
    const interview = await Interview.findById(context.interview);
    if (!interview || interview.revision !== context.interviewRevision) return false;
    if (['invited', 'accepted', 'reschedule_requested'].includes(interview.status)) {
      const application = await Application.findById(interview.application).select('status');
      if (!application || !['submitted', 'reviewing', 'shortlisted'].includes(application.status))
        return false;
    }
    if (
      context.reminder &&
      (!['invited', 'accepted', 'reschedule_requested'].includes(interview.status) ||
        interview.startAt <= new Date())
    )
      return false;
    if (String(interview.candidate) !== String(notification.recipient)) {
      const job = await Job.findById(interview.job);
      if (
        !job ||
        !(await hiringRecipients(job)).map(String).includes(String(notification.recipient))
      )
        return false;
    }
  }
  if (context?.conversation) {
    const conversation = await Conversation.findById(context.conversation);
    if (
      !conversation ||
      conversation.blockedBy.length ||
      ![conversation.candidate, conversation.recruiter]
        .map(String)
        .includes(String(notification.recipient))
    )
      return false;
    const recruiter = await User.findById(conversation.recruiter);
    const candidate = await User.findById(conversation.candidate).select('status');
    const job = await Job.findById(conversation.job);
    if (
      !job ||
      !recruiter ||
      recruiter.status === 'suspended' ||
      !candidate ||
      candidate.status === 'suspended' ||
      !(await canManageJob(recruiter, job))
    )
      return false;
  }
  if (context?.savedSearch) {
    const search = await SavedSearch.findById(context.savedSearch);
    if (
      !search ||
      !search.enabled ||
      search.revision !== context.savedSearchRevision ||
      String(search.owner) !== String(notification.recipient)
    )
      return false;
    if (!(await Job.exists({ _id: context.job, ...activeJobFilter() }))) return false;
  }
  return true;
}

export async function notifyUsers(recipients, event, { strict = false } = {}) {
  const ids = [...new Set(recipients.filter(Boolean).map(String))];
  try {
    const users = await User.find({ _id: { $in: ids }, status: { $ne: 'suspended' } }).select(
      'notificationPreferences emailVerificationVersion emailVerifiedAt',
    );
    for (const user of users) {
      const preference = notificationPreferenceKeys[event.group];
      const emailEnabled =
        user.notificationPreferences?.[preference] !== false &&
        !(user.emailVerificationVersion >= 1 && !user.emailVerifiedAt);
      await Notification.updateOne(
        { recipient: user._id, eventKey: event.eventKey },
        {
          $setOnInsert: {
            ...event,
            recipient: user._id,
            email: {
              status: emailEnabled ? 'pending' : 'disabled',
              attempts: 0,
              nextAttemptAt: new Date(),
            },
          },
        },
        { upsert: true, setDefaultsOnInsert: true },
      );
    }
  } catch (error) {
    if (strict) throw error;
    // A committed application/connection must not be reported as failed due to an alert error.
    console.error('An activity notification could not be queued. The original action was saved.');
  }
}
export async function hiringRecipients(job) {
  if (!job.companyId) return [job.recruiter];
  const company = await Company.findById(job.companyId).select('members');
  return (
    company?.members
      .filter(
        (member) =>
          ['owner', 'manager'].includes(member.role) ||
          String(member.user) === String(job.recruiter),
      )
      .map((member) => member.user) || [job.recruiter]
  );
}
export async function deliverPendingNotifications({ limit = 20, sender = sendMail } = {}) {
  let delivered = 0;
  for (let i = 0; i < limit; i++) {
    const now = new Date();
    const notification = await Notification.findOneAndUpdate(
      {
        'email.attempts': { $lt: 5 },
        $or: [
          { 'email.status': { $in: ['pending', 'failed'] }, 'email.nextAttemptAt': { $lte: now } },
          { 'email.status': 'sending', 'email.leaseUntil': { $lte: now } },
        ],
      },
      {
        $set: { 'email.status': 'sending', 'email.leaseUntil': new Date(Date.now() + 60000) },
        $inc: { 'email.attempts': 1 },
      },
      {
        sort: { 'email.nextAttemptAt': 1, createdAt: 1 },
        returnDocument: 'after',
      },
    );
    if (!notification) break;
    const claim = {
      _id: notification._id,
      'email.status': 'sending',
      'email.attempts': notification.email.attempts,
    };
    const user = await User.findById(notification.recipient).select(
      'email status notificationPreferences emailVerificationVersion emailVerifiedAt',
    );
    const preference = notificationPreferenceKeys[notification.group];
    if (
      !user ||
      user.status === 'suspended' ||
      (user.emailVerificationVersion >= 1 && !user.emailVerifiedAt) ||
      user.notificationPreferences?.[preference] === false ||
      !(await notificationStillRelevant(notification))
    ) {
      await Notification.updateOne(claim, {
        $set: { 'email.status': 'disabled' },
        $unset: { 'email.leaseUntil': 1 },
      });
      continue;
    }
    try {
      const result = await sender({
        to: user.email,
        subject: notification.title + ' · NextHire',
        text:
          notification.message +
          '\n\nOpen NextHire:\n' +
          env.appUrl +
          notification.actionUrl +
          '\n\nManage activity email preferences in your NextHire notification settings.',
      });
      await Notification.updateOne(claim, {
        $set: {
          'email.status': 'sent',
          'email.sentAt': new Date(),
          'email.delivery': result.delivery,
        },
        $unset: { 'email.leaseUntil': 1 },
      });
      delivered++;
    } catch {
      await Notification.updateOne(claim, {
        $set: {
          'email.status': 'failed',
          'email.nextAttemptAt': new Date(
            Date.now() + Math.min(3600000, 30000 * 2 ** notification.email.attempts),
          ),
        },
        $unset: { 'email.leaseUntil': 1 },
      });
    }
  }
  return delivered;
}
export function startNotificationWorker() {
  let stopped = false;
  let inFlight = null;
  const tick = () => {
    if (stopped || inFlight) return;
    inFlight = withWriteLease(() => deliverPendingNotifications({ limit: 10 }), {
      skipIfBusy: true,
    })
      .catch(() => recordOperationalError({ code: 'EMAIL_WORKER_FAILED', source: 'notifications' }))
      .finally(() => {
        inFlight = null;
      });
  };
  const timer = setInterval(tick, 5000);
  timer.unref();
  tick();
  return async () => {
    stopped = true;
    clearInterval(timer);
    await inFlight;
  };
}
