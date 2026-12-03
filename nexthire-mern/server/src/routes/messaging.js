import { Router } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { Conversation, Message, MessageReport } from '../models/Conversation.js';
import { Notification } from '../models/Notification.js';
import { Job } from '../models/Job.js';
import { User } from '../models/User.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { applicationAccess } from '../lib/hiring-access.js';
import { canManageJob, jobAccessFilter } from '../lib/companies.js';
import { conversationAccess, conversationView } from '../lib/messaging.js';
import { pagination, validId, validate } from '../lib/validation.js';
import { assert } from '../lib/errors.js';
import { notifyUsers } from '../lib/notifications.js';
import { audit } from '../lib/audit.js';

export const messagingRouter = Router();
messagingRouter.use(requireAuth);
messagingRouter.get('/reports', requireRole('admin'), async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 12);
  const filter = {};
  if (req.query.status)
    filter.status = validate(z.enum(['open', 'resolved', 'dismissed']), req.query.status);
  const [reports, total] = await Promise.all([
    MessageReport.find(filter)
      .populate({
        path: 'message',
        select: 'text sender createdAt',
        populate: { path: 'sender', select: 'name role' },
      })
      .populate('reporter', 'name email')
      .populate({
        path: 'conversation',
        select: 'job candidate recruiter',
        populate: [
          { path: 'job', select: 'title company' },
          { path: 'candidate', select: 'name' },
          { path: 'recruiter', select: 'name' },
        ],
      })
      .populate('reviewedBy', 'name')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    MessageReport.countDocuments(filter),
  ]);
  res.json({ reports, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
messagingRouter.patch('/reports/:id', requireRole('admin'), async (req, res) => {
  const data = validate(
    z
      .object({
        status: z.enum(['resolved', 'dismissed']),
        adminNote: z.string().trim().min(5).max(1500),
      })
      .strict(),
    req.body,
  );
  const report = await MessageReport.findOneAndUpdate(
    { _id: validId(req.params.id), status: 'open' },
    { $set: { ...data, reviewedBy: req.user._id, reviewedAt: new Date() } },
    { returnDocument: 'after' },
  );
  assert(report, 409, 'This report is unavailable or has already been reviewed.');
  await audit(req.user, 'message_report.' + data.status, report._id, report.reason);
  res.json({ report, message: 'Message report reviewed.' });
});
messagingRouter.use(requireRole(['candidate', 'recruiter']));
messagingRouter.get('/', async (req, res) => {
  const { page, limit, skip } = pagination(req.query, 12);
  const filter =
    req.user.role === 'candidate'
      ? { candidate: req.user._id }
      : {
          recruiter: req.user._id,
          job: { $in: await Job.distinct('_id', await jobAccessFilter(req.user)) },
        };
  const [items, total] = await Promise.all([
    Conversation.find(filter).sort({ lastMessageAt: -1, _id: -1 }).skip(skip).limit(limit),
    Conversation.countDocuments(filter),
  ]);
  const conversations = await Promise.all(items.map((item) => conversationView(item, req.user)));
  res.json({ conversations, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});
messagingRouter.post('/', async (req, res) => {
  const { applicationId } = validate(z.object({ applicationId: z.string() }).strict(), req.body);
  const { application, job } = await applicationAccess(applicationId, req.user);
  let recruiter = req.user;
  if (req.user.role === 'candidate') {
    recruiter = await User.findById(job.recruiter).select('role status');
    assert(
      recruiter && recruiter.status !== 'suspended' && (await canManageJob(recruiter, job)),
      409,
      'The original hiring contact is unavailable. A current reviewer can start a new conversation.',
    );
  }
  const other = await User.findById(application.candidate).select('status');
  assert(other && other.status !== 'suspended', 409, 'This candidate is unavailable.');
  const filter = { application: application._id, recruiter: recruiter._id };
  let conversation;
  try {
    conversation = await Conversation.findOneAndUpdate(
      filter,
      { $setOnInsert: { ...filter, job: job._id, candidate: application.candidate } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    conversation = await Conversation.findOne(filter);
  }
  res.status(200).json({ conversation: await conversationView(conversation, req.user) });
});
messagingRouter.get('/:id', async (req, res) => {
  const { conversation } = await conversationAccess(validId(req.params.id), req.user);
  res.json({ conversation: await conversationView(conversation, req.user) });
});
messagingRouter.get('/:id/messages', async (req, res) => {
  await conversationAccess(validId(req.params.id), req.user);
  const limit = validate(z.coerce.number().int().min(1).max(50).default(30), req.query.limit);
  const filter = { conversation: req.params.id };
  if (req.query.before) {
    const before = await Message.findOne({
      _id: validId(req.query.before),
      conversation: req.params.id,
    });
    assert(before, 400, 'Invalid message cursor.');
    filter.$or = [
      { createdAt: { $lt: before.createdAt } },
      { createdAt: before.createdAt, _id: { $lt: before._id } },
    ];
  }
  const messages = await Message.find(filter)
    .select('conversation sender text createdAt')
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const more = messages.length > limit;
  if (more) messages.pop();
  res.json({
    messages: messages.reverse(),
    nextBefore: more ? String(messages[0]?._id || '') : null,
  });
});
const messageLimit = rateLimit({
  windowMs: 10 * 60000,
  limit: 60,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'You have sent many messages. Please wait before sending more.' },
});
messagingRouter.post('/:id/messages', messageLimit, async (req, res) => {
  const data = validate(
    z.object({ text: z.string().trim().min(1).max(4000), clientId: z.uuid() }).strict(),
    req.body,
  );
  const { conversation, job, canSend } = await conversationAccess(validId(req.params.id), req.user);
  assert(canSend, 409, 'Messaging is paused for this conversation.');
  const filter = { conversation: conversation._id, sender: req.user._id, clientId: data.clientId };
  let message = await Message.findOne(filter);
  if (message) {
    assert(message.text === data.text, 409, 'This message reference was already used.');
    return res.json({ message, notice: 'Message already sent.' });
  }
  try {
    message = await Message.create({ ...filter, text: data.text });
  } catch (error) {
    if (error.code !== 11000) throw error;
    message = await Message.findOne(filter);
    assert(message?.text === data.text, 409, 'This message reference was already used.');
    return res.json({ message });
  }
  await Conversation.updateOne(
    { _id: conversation._id },
    { $max: { lastMessageAt: message.createdAt } },
  );
  const recipient =
    String(conversation.candidate) === String(req.user._id)
      ? conversation.recruiter
      : conversation.candidate;
  await notifyUsers([recipient], {
    eventKey: 'message:' + message._id,
    group: 'messages',
    title: 'A new message on NextHire',
    message:
      req.user.name +
      ' sent you a message about ' +
      job.title +
      '. Open your conversation to read it.',
    actionUrl: '/dashboard/messages?conversation=' + conversation._id,
    context: { conversation: conversation._id, message: message._id, messageAt: message.createdAt },
  });
  res.status(201).json({ message });
});
messagingRouter.post('/:id/read', async (req, res) => {
  const { conversation } = await conversationAccess(validId(req.params.id), req.user);
  const { through } = validate(z.object({ through: z.string() }).strict(), req.body);
  const message = await Message.findOne({ _id: validId(through), conversation: conversation._id });
  assert(message, 400, 'Read marker must reference a message in this conversation.');
  const key = req.user.role === 'candidate' ? 'candidateRead' : 'recruiterRead';
  await Conversation.updateOne(
    {
      _id: conversation._id,
      $or: [
        { [key + '.at']: null },
        { [key + '.at']: { $exists: false } },
        { [key + '.at']: { $lt: message.createdAt } },
        { [key + '.at']: message.createdAt, [key + '.id']: { $lt: message._id } },
      ],
    },
    { $set: { [key]: { at: message.createdAt, id: message._id } } },
  );
  await Notification.updateMany(
    {
      recipient: req.user._id,
      'context.conversation': conversation._id,
      readAt: null,
      $or: [
        { 'context.messageAt': { $lt: message.createdAt } },
        { 'context.messageAt': message.createdAt, 'context.message': { $lte: message._id } },
      ],
    },
    { $set: { readAt: new Date() } },
  );
  res.json({ message: 'Conversation marked as read.' });
});
messagingRouter.patch('/:id/block', async (req, res) => {
  const { blocked } = validate(z.object({ blocked: z.boolean() }).strict(), req.body);
  const { conversation } = await conversationAccess(validId(req.params.id), req.user);
  await Conversation.updateOne(
    { _id: conversation._id },
    blocked ? { $addToSet: { blockedBy: req.user._id } } : { $pull: { blockedBy: req.user._id } },
  );
  res.json({
    message: blocked
      ? 'Conversation blocked. Both participants can still review its history.'
      : 'Your block was removed.',
  });
});
const reportLimit = rateLimit({
  windowMs: 3600000,
  limit: 10,
  keyGenerator: (req) => String(req.user._id),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});
messagingRouter.post('/:id/report', reportLimit, async (req, res) => {
  const { conversation } = await conversationAccess(validId(req.params.id), req.user);
  const data = validate(
    z
      .object({
        messageId: z.string(),
        reason: z.enum(['harassment', 'scam', 'inappropriate', 'other']),
        details: z.string().trim().min(10).max(2000),
      })
      .strict(),
    req.body,
  );
  const message = await Message.findOne({
    _id: validId(data.messageId),
    conversation: conversation._id,
  });
  assert(
    message && String(message.sender) !== String(req.user._id),
    400,
    'Choose a received message from this conversation.',
  );
  const report = await MessageReport.create({
    conversation: conversation._id,
    message: message._id,
    reporter: req.user._id,
    reason: data.reason,
    details: data.details,
  });
  res
    .status(201)
    .json({
      report: { _id: report._id, status: report.status },
      message:
        'Report submitted to the administrator. Your report is not shown to the other participant.',
    });
});
