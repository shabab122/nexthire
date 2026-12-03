import mongoose from 'mongoose';
import { Conversation, Message } from '../models/Conversation.js';
import { Job } from '../models/Job.js';
import { User } from '../models/User.js';
import { canManageJob } from './companies.js';
import { assert } from './errors.js';

export async function conversationAccess(id, user) {
  const conversation = await Conversation.findById(id);
  assert(conversation, 404, 'Conversation not found.');
  const isCandidate =
    user.role === 'candidate' && String(conversation.candidate) === String(user._id);
  const isRecruiter =
    user.role === 'recruiter' && String(conversation.recruiter) === String(user._id);
  assert(isCandidate || isRecruiter, 403, 'This conversation is private to its participants.');
  const job = await Job.findById(conversation.job);
  const recruiter = await User.findById(conversation.recruiter).select('role status');
  const recruiterHasAccess = Boolean(
    job && recruiter && recruiter.status !== 'suspended' && (await canManageJob(recruiter, job)),
  );
  assert(
    !isRecruiter || recruiterHasAccess,
    403,
    'You are no longer a reviewer for this application.',
  );
  const candidate = await User.findById(conversation.candidate).select('status');
  const blocked = conversation.blockedBy.length > 0;
  return {
    conversation,
    job,
    isCandidate,
    canSend:
      recruiterHasAccess && candidate?.status !== 'suspended' && Boolean(candidate) && !blocked,
    blocked,
    blockedByMe: conversation.blockedBy.some((id) => String(id) === String(user._id)),
  };
}
export function unreadFilter(conversation, user) {
  const cursor =
    user.role === 'candidate' ? conversation.candidateRead : conversation.recruiterRead;
  const at = cursor?.at || new Date(0);
  return {
    conversation: conversation._id,
    sender: { $ne: user._id },
    $or: [
      { createdAt: { $gt: at } },
      {
        createdAt: at,
        _id: { $gt: cursor?.id || new mongoose.Types.ObjectId('000000000000000000000000') },
      },
    ],
  };
}
export async function conversationView(conversation, user) {
  const access = await conversationAccess(conversation._id, user);
  const item = await Conversation.findById(conversation._id)
    .populate('job', 'title company')
    .populate('candidate', 'name role avatarFile')
    .populate('recruiter', 'name role company avatarFile')
    .lean();
  const { blockedBy, candidateRead, recruiterRead, __v, ...view } = item;
  return {
    ...view,
    blocked: access.blocked,
    blockedByMe: access.blockedByMe,
    canSend: access.canSend,
    unread: await Message.countDocuments(unreadFilter(conversation, user)),
  };
}
