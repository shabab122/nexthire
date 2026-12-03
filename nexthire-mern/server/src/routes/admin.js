import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { User } from '../models/User.js';
import { Job } from '../models/Job.js';
import { Application } from '../models/Application.js';
import { Company } from '../models/Company.js';
import { Contact } from '../models/Contact.js';
import { JobReport } from '../models/JobReport.js';
import { AuditLog } from '../models/AuditLog.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validId, validate, pagination, queryText } from '../lib/validation.js';
import { assert, escapeRegex } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { sendMail } from '../lib/mail.js';
import { env } from '../config/env.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));
function search(query, fields) {
  const q = queryText(query.q);
  return q ? { $or: fields.map((field) => ({ [field]: new RegExp(escapeRegex(q), 'i') })) } : {};
}
function enumeration(query, name, choices, filter) {
  if (query[name]) filter[name] = validate(z.enum(choices), query[name]);
}
async function list(model, filter, req, res, options = {}) {
  const { page, limit, skip } = pagination(req.query, 12);
  let query = model.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit);
  if (options.select) query = query.select(options.select);
  if (options.populate) query = query.populate(options.populate);
  const [items, total] = await Promise.all([query.lean(), model.countDocuments(filter)]);
  res.json({ items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}
adminRouter.get('/summary', async (_req, res) => {
  const [
    users,
    recruiters,
    jobs,
    applications,
    companies,
    pendingVerification,
    pendingJobs,
    openReports,
    unreadContacts,
    recent,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: 'recruiter' }),
    Job.countDocuments({ status: { $ne: 'deleted' } }),
    Application.countDocuments(),
    Company.countDocuments(),
    User.countDocuments({ role: 'recruiter', 'recruiterVerification.status': 'pending' }),
    Job.countDocuments({ moderationStatus: 'pending', status: { $ne: 'deleted' } }),
    JobReport.countDocuments({ status: { $in: ['open', 'reviewing'] } }),
    Contact.countDocuments({ status: 'unread' }),
    AuditLog.find().sort({ createdAt: -1 }).limit(8).populate('actor', 'name').lean(),
  ]);
  res.json({
    stats: {
      users,
      recruiters,
      jobs,
      applications,
      companies,
      pendingVerification,
      pendingJobs,
      openReports,
      unreadContacts,
    },
    recent,
    mailMode: env.mailMode,
  });
});
adminRouter.get('/users', (req, res) => {
  const filter = search(req.query, ['name', 'email', 'company']);
  enumeration(req.query, 'role', ['candidate', 'recruiter', 'admin'], filter);
  enumeration(req.query, 'status', ['active', 'suspended'], filter);
  return list(User, filter, req, res, {
    select: 'name email role status company headline createdAt recruiterVerification.status',
  });
});
adminRouter.patch('/users/:id/status', async (req, res) => {
  const { status } = validate(z.object({ status: z.enum(['active', 'suspended']) }), req.body);
  const user = await User.findById(validId(req.params.id));
  assert(user, 404, 'User not found.');
  assert(user.role !== 'admin', 400, 'Administrator accounts cannot be suspended from this panel.');
  if (user.status !== status) {
    await User.updateOne({ _id: user._id }, { $set: { status }, $inc: { sessionVersion: 1 } });
    if (status === 'suspended')
      await Job.updateMany(
        { recruiter: user._id, status: { $ne: 'deleted' } },
        {
          $set: {
            moderationStatus: 'hidden',
            moderationNote: 'Recruiter account suspended by an administrator.',
          },
        },
      );
    await audit(req.user, 'user.' + status, user._id, user.email);
  }
  res.json({
    message:
      status === 'suspended'
        ? 'Account suspended, sessions revoked and job posts hidden.'
        : 'Account restored. Hidden jobs remain available for admin review.',
  });
});
adminRouter.get('/recruiters', (req, res) => {
  const filter = { ...search(req.query, ['name', 'email', 'company']), role: 'recruiter' };
  if (req.query.verification)
    filter['recruiterVerification.status'] = validate(
      z.enum(['unverified', 'pending', 'verified', 'rejected']),
      req.query.verification,
    );
  return list(User, filter, req, res, {
    select: 'name email company website status recruiterVerification createdAt',
  });
});
adminRouter.patch('/recruiters/:id/verification', async (req, res) => {
  const { status, note } = validate(
    z
      .object({
        status: z.enum(['verified', 'rejected', 'pending']),
        note: z.string().trim().max(1000).default(''),
      })
      .refine((data) => data.status !== 'rejected' || data.note.length >= 10, {
        message: 'Explain the rejection in at least 10 characters',
      }),
    req.body,
  );
  const user = await User.findOne({ _id: validId(req.params.id), role: 'recruiter' });
  assert(user, 404, 'Recruiter not found.');
  assert(
    user.status !== 'suspended' || status !== 'verified',
    400,
    'Restore this account before verifying it.',
  );
  await User.updateOne(
    { _id: user._id },
    {
      $set: {
        'recruiterVerification.status': status,
        'recruiterVerification.adminNote': note,
        'recruiterVerification.reviewedAt': new Date(),
        'recruiterVerification.reviewedBy': req.user._id,
      },
    },
  );
  if (status === 'verified')
    await Job.updateMany(
      { recruiter: user._id, moderationStatus: 'pending', status: { $ne: 'deleted' } },
      [
        {
          $set: {
            moderationStatus: 'approved',
            moderationNote: '',
            publishedAt: {
              $cond: [
                { $eq: ['$status', 'open'] },
                { $ifNull: ['$publishedAt', '$$NOW'] },
                '$publishedAt',
              ],
            },
          },
        },
      ],
      { updatePipeline: true },
    );
  await audit(req.user, 'recruiter.' + status, user._id, note);
  res.json({
    message:
      status === 'verified'
        ? 'Recruiter verified. Their pending job posts are approved.'
        : 'Verification decision saved.',
  });
});
adminRouter.get('/jobs', (req, res) => {
  const filter = search(req.query, ['title', 'company']);
  enumeration(req.query, 'status', ['open', 'closed', 'deleted'], filter);
  enumeration(req.query, 'moderationStatus', ['pending', 'approved', 'rejected', 'hidden'], filter);
  return list(Job, filter, req, res, { populate: { path: 'recruiter', select: 'name email' } });
});
adminRouter.patch('/jobs/:id', async (req, res) => {
  const data = validate(
    z
      .object({
        moderationStatus: z.enum(['approved', 'pending', 'rejected', 'hidden']),
        moderationNote: z.string().trim().max(1000).default(''),
        featured: z.boolean().optional(),
      })
      .refine(
        (value) =>
          !['rejected', 'hidden'].includes(value.moderationStatus) ||
          value.moderationNote.length >= 10,
        { message: 'Give a moderation reason of at least 10 characters' },
      ),
    req.body,
  );
  const job = await Job.findOne({ _id: validId(req.params.id), status: { $ne: 'deleted' } });
  assert(job, 404, 'Job not found or already removed.');
  if (data.moderationStatus === 'approved') {
    const recruiter = await User.findById(job.recruiter);
    assert(
      recruiter && recruiter.status !== 'suspended',
      400,
      'Restore the recruiter account before approving its job.',
    );
  }
  Object.assign(job, data);
  await job.save();
  await audit(
    req.user,
    'job.moderated',
    job._id,
    data.moderationStatus + ': ' + data.moderationNote,
  );
  res.json({ message: 'Job moderation updated.', job });
});
adminRouter.get('/reports', (req, res) => {
  const filter = {};
  enumeration(req.query, 'status', ['open', 'reviewing', 'resolved', 'dismissed'], filter);
  return list(JobReport, filter, req, res, {
    populate: [
      { path: 'job', select: 'title company moderationStatus status' },
      { path: 'reporter', select: 'name email' },
    ],
  });
});
adminRouter.patch('/reports/:id', async (req, res) => {
  const { status, note, hideJob } = validate(
    z.object({
      status: z.enum(['reviewing', 'resolved', 'dismissed']),
      note: z.string().trim().min(10).max(1000),
      hideJob: z.boolean().default(false),
    }),
    req.body,
  );
  const report = await JobReport.findById(validId(req.params.id));
  assert(report, 404, 'Report not found.');
  if (hideJob)
    await Job.updateOne(
      { _id: report.job },
      { $set: { moderationStatus: 'hidden', moderationNote: note } },
    );
  Object.assign(report, {
    status,
    adminNote: note,
    reviewedBy: req.user._id,
    reviewedAt: new Date(),
  });
  await report.save();
  await audit(req.user, 'report.' + status, report._id, note);
  res.json({
    message: hideJob
      ? 'Report updated and job hidden from public listings.'
      : 'Report review saved.',
  });
});
adminRouter.get('/contacts', (req, res) => {
  const filter = search(req.query, ['name', 'email', 'subject']);
  enumeration(req.query, 'status', ['unread', 'read', 'replied', 'resolved'], filter);
  return list(Contact, filter, req, res);
});
const replyLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
adminRouter.patch('/contacts/:id', replyLimit, async (req, res) => {
  const { status, reply } = validate(
    z
      .object({
        status: z.enum(['read', 'replied', 'resolved']),
        reply: z.string().trim().max(5000).default(''),
      })
      .refine((data) => data.status !== 'replied' || data.reply.length >= 10, {
        message: 'A reply must contain at least 10 characters',
      }),
    req.body,
  );
  const contact = await Contact.findById(validId(req.params.id));
  assert(contact, 404, 'Message not found.');
  let delivery;
  if (status === 'replied') {
    try {
      ({ delivery } = await sendMail({
        to: contact.email,
        subject: 'Re: ' + contact.subject,
        text: reply + '\n\nNextHire Support',
      }));
    } catch {
      return res.status(502).json({
        message:
          'The reply could not be delivered. Check SMTP settings and try again; no reply was recorded.',
      });
    }
    contact.reply = reply;
    contact.repliedAt = new Date();
  }
  contact.status = status;
  await contact.save();
  await audit(req.user, 'contact.' + status, contact._id);
  res.json({
    message:
      status === 'replied'
        ? delivery === 'smtp'
          ? 'Reply sent.'
          : 'Reply written to the local mail inbox.'
        : 'Message status updated.',
  });
});
adminRouter.get('/audit', (req, res) =>
  list(AuditLog, search(req.query, ['action', 'detail']), req, res, {
    populate: { path: 'actor', select: 'name email' },
  }),
);
