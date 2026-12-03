import { randomUUID } from 'node:crypto';
import { SavedSearch } from '../models/SavedSearch.js';
import { Job } from '../models/Job.js';
import { User } from '../models/User.js';
import { buildJobSearch } from './job-search.js';
import { notifyUsers } from './notifications.js';

export async function migratePublishedDates() {
  await Job.updateMany(
    {
      publishedAt: { $exists: false },
      moderationStatus: { $nin: ['pending', 'hidden', 'rejected'] },
    },
    [{ $set: { publishedAt: { $ifNull: ['$createdAt', '$$NOW'] } } }],
    { updatePipeline: true },
  );
}
export async function processSavedSearches({ now = new Date(), limit = 10, batchSize = 20 } = {}) {
  let queued = 0;
  for (let n = 0; n < limit; n++) {
    const token = randomUUID();
    const search = await SavedSearch.findOneAndUpdate(
      {
        enabled: true,
        leaseUntil: { $lte: now },
        $or: [
          { lastCheckedAt: null },
          { lastCheckedAt: { $lte: new Date(now.getTime() - 60000) } },
        ],
      },
      { $set: { leaseToken: token, leaseUntil: new Date(now.getTime() + 120000) } },
      { sort: { lastCheckedAt: 1, _id: 1 }, returnDocument: 'after' },
    );
    if (!search) break;
    const claim = { _id: search._id, enabled: true, revision: search.revision, leaseToken: token };
    try {
      const owner = await User.findById(search.owner).select('status');
      if (owner && owner.status !== 'suspended') {
        const { filter } = buildJobSearch(search.criteria);
        const after = search.cursorId
          ? {
              $or: [
                { publishedAt: { $gt: search.cursorAt } },
                { publishedAt: search.cursorAt, _id: { $gt: search.cursorId } },
              ],
            }
          : { publishedAt: { $gte: search.cursorAt } };
        const jobs = await Job.find({ $and: [filter, after, { publishedAt: { $lte: now } }] })
          .sort({ publishedAt: 1, _id: 1 })
          .limit(batchSize)
          .lean();
        for (const job of jobs) {
          if (!(await SavedSearch.exists(claim))) break;
          await notifyUsers(
            [search.owner],
            {
              eventKey: 'saved-search:' + search._id + ':' + job._id,
              group: 'jobs',
              title: 'A new match for ' + search.name,
              message:
                job.title +
                ' at ' +
                job.company +
                ' matches your saved search. Review the role before applying.',
              actionUrl: '/jobs/' + job._id,
              context: {
                savedSearch: search._id,
                savedSearchRevision: search.revision,
                job: job._id,
              },
            },
            { strict: true },
          );
          await SavedSearch.updateOne(claim, {
            $set: { cursorAt: job.publishedAt, cursorId: job._id },
          });
          queued++;
        }
      }
      await SavedSearch.updateOne(claim, { $set: { lastCheckedAt: now } });
    } finally {
      await SavedSearch.updateOne(
        { _id: search._id, leaseToken: token },
        { $set: { leaseUntil: new Date(0) }, $unset: { leaseToken: 1 } },
      );
    }
  }
  return queued;
}
