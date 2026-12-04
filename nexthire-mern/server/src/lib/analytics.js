import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { JobView } from '../models/JobView.js';
import { Job, isJobOpen } from '../models/Job.js';
import { Application } from '../models/Application.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { canManageJob, jobAccessFilter, requireCompanyMember } from './companies.js';
import { assert } from './errors.js';
import { validate, validId } from './validation.js';

export function reportRange(query, now = new Date()) {
  const to = validate(z.iso.date().default(now.toISOString().slice(0, 10)), query.to);
  const defaultFrom = new Date(new Date(to).getTime() - 29 * 86400000).toISOString().slice(0, 10);
  const from = validate(z.iso.date().default(defaultFrom), query.from);
  const start = new Date(from + 'T00:00:00.000Z'),
    end = new Date(to + 'T00:00:00.000Z');
  assert(
    start <= end && end - start <= 365 * 86400000 && end <= now,
    400,
    'Choose an ordered date range of up to one year, ending today or earlier.',
  );
  return { from, to, start, end: new Date(end.getTime() + 86400000) };
}
export async function recordJobView(req, job) {
  if (
    !isJobOpen(job) ||
    req.user?.role === 'admin' ||
    (req.user && (await canManageJob(req.user, job)))
  )
    return;
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  const key = req.user ? 'account:' + req.user._id : 'network:' + (req.ip || 'unknown');
  const visitorHash = createHmac('sha256', env.jwtSecret)
    .update(String(job._id) + ':' + day.toISOString() + ':' + key)
    .digest('hex');
  await JobView.updateOne(
    { job: job._id, day, visitorHash },
    { $setOnInsert: { expiresAt: new Date(day.getTime() + 90 * 86400000) } },
    { upsert: true, setDefaultsOnInsert: true },
  );
}
export async function reportScope(user, query) {
  const filter = await jobAccessFilter(user);
  if (query.company) {
    const company = await requireCompanyMember(validId(query.company), user);
    filter.companyId = company._id;
  }
  if (query.job) filter._id = validId(query.job);
  return Job.distinct('_id', filter);
}
export async function hiringReport(user, query) {
  const range = reportRange(query),
    ids = await reportScope(user, query);
  const applicationMatch = { job: { $in: ids }, createdAt: { $gte: range.start, $lt: range.end } };
  const [jobs, views, applications, changes, people] = await Promise.all([
    Job.find({ _id: { $in: ids } })
      .select('title company status moderationStatus deadline createdAt')
      .lean(),
    JobView.aggregate([
      { $match: { job: { $in: ids }, day: { $gte: range.start, $lt: range.end } } },
      {
        $group: {
          _id: { job: '$job', day: { $dateToString: { format: '%Y-%m-%d', date: '$day' } } },
          count: { $sum: 1 },
        },
      },
    ]),
    Application.aggregate([
      { $match: applicationMatch },
      {
        $group: {
          _id: {
            job: '$job',
            status: '$status',
            day: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          },
          count: { $sum: 1 },
        },
      },
    ]),
    Application.aggregate([
      { $match: { job: { $in: ids } } },
      { $unwind: '$history' },
      {
        $match: { 'history.at': { $gte: range.start, $lt: range.end }, 'history.source': 'event' },
      },
      { $group: { _id: '$history.to', count: { $sum: 1 } } },
    ]),
    user.role === 'admin'
      ? Promise.all([
          User.countDocuments({ role: 'candidate' }),
          User.countDocuments({ role: 'recruiter' }),
          User.countDocuments({ status: 'suspended' }),
        ])
      : Promise.resolve(null),
  ]);
  const stages = ['submitted', 'reviewing', 'shortlisted', 'hired', 'rejected', 'withdrawn'];
  const rows = jobs
    .map((job) => {
      const entries = applications.filter((entry) => String(entry._id.job) === String(job._id));
      return {
        ...job,
        views: views
          .filter((entry) => String(entry._id.job) === String(job._id))
          .reduce((sum, e) => sum + e.count, 0),
        applications: entries.reduce((sum, e) => sum + e.count, 0),
        stages: Object.fromEntries(
          stages.map((stage) => [
            stage,
            entries.filter((e) => e._id.status === stage).reduce((sum, e) => sum + e.count, 0),
          ]),
        ),
      };
    })
    .sort(
      (a, b) =>
        b.applications - a.applications || b.views - a.views || a.title.localeCompare(b.title),
    );
  const daily = [];
  for (let time = range.start.getTime(); time < range.end.getTime(); time += 86400000) {
    const day = new Date(time).toISOString().slice(0, 10);
    daily.push({
      day,
      views: views.filter((e) => e._id.day === day).reduce((sum, e) => sum + e.count, 0),
      applications: applications
        .filter((e) => e._id.day === day)
        .reduce((sum, e) => sum + e.count, 0),
    });
  }
  return {
    range: { from: range.from, to: range.to, timezone: 'UTC' },
    summary: {
      jobs: jobs.length,
      openJobs: jobs.filter((j) => isJobOpen(j)).length,
      views: rows.reduce((sum, row) => sum + row.views, 0),
      applications: rows.reduce((sum, row) => sum + row.applications, 0),
      ...(people
        ? { candidates: people[0], recruiters: people[1], suspendedAccounts: people[2] }
        : {}),
    },
    stages: Object.fromEntries(
      stages.map((stage) => [stage, rows.reduce((sum, row) => sum + row.stages[stage], 0)]),
    ),
    transitions: Object.fromEntries(changes.map((entry) => [entry._id, entry.count])),
    daily,
    jobs: rows,
    viewNote:
      'Views are approximate daily viewers, deduplicated per job/day; raw IP addresses are not stored. View records are retained for 90 days.',
  };
}
export function csvCell(value) {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function reportCsv(report) {
  const columns = [
    'Job',
    'Company',
    'Status',
    'Daily viewers',
    'Applications',
    'Submitted',
    'Reviewing',
    'Shortlisted',
    'Hired',
    'Rejected',
    'Withdrawn',
  ];
  const lines = [
    columns,
    ...report.jobs.map((job) => [
      job.title,
      job.company,
      job.status,
      job.views,
      job.applications,
      ...['submitted', 'reviewing', 'shortlisted', 'hired', 'rejected', 'withdrawn'].map(
        (stage) => job.stages[stage],
      ),
    ]),
  ];
  return '\ufeff' + lines.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
