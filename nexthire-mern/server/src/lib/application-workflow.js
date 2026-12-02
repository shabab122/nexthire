import mongoose from 'mongoose';
import { Application } from '../models/Application.js';

export const applicationStatuses = [
  'submitted',
  'reviewing',
  'shortlisted',
  'rejected',
  'hired',
  'withdrawn',
];
export const recruiterTransitions = {
  submitted: ['reviewing', 'shortlisted', 'rejected'],
  reviewing: ['shortlisted', 'rejected'],
  shortlisted: ['hired', 'rejected'],
  rejected: [],
  hired: [],
  withdrawn: [],
};
export function applicationView(application) {
  const item = typeof application.toObject === 'function' ? application.toObject() : application;
  return { ...item, allowedStatuses: recruiterTransitions[item.status] || [] };
}
export function statusEvent(from, to, actor, note = '') {
  return {
    _id: new mongoose.Types.ObjectId(),
    from,
    to,
    actor,
    note,
    at: new Date(),
    source: 'event',
  };
}
export async function migrateApplicationHistory() {
  await Application.updateMany(
    { $or: [{ history: { $exists: false } }, { history: { $size: 0 } }] },
    [
      {
        $set: {
          history: [
            {
              from: null,
              to: '$status',
              actor: null,
              at: new Date(),
              note: 'Existing application imported. Earlier status changes were not recorded.',
              source: 'legacy',
            },
          ],
        },
      },
    ],
    { updatePipeline: true },
  );
}
