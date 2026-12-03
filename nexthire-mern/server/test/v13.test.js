import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.MAIL_MODE = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.APP_URL = 'http://localhost:5173';
const { app } = await import('../src/app.js');
const { connectDatabase } = await import('../src/config/db.js');
const { User } = await import('../src/models/User.js');
const { Job } = await import('../src/models/Job.js');
const { Application } = await import('../src/models/Application.js');
const { Company } = await import('../src/models/Company.js');
const { HiringNote } = await import('../src/models/HiringNote.js');
const { Interview } = await import('../src/models/Interview.js');
const { Conversation, Message, MessageReport } = await import('../src/models/Conversation.js');
const { Notification } = await import('../src/models/Notification.js');
const { SavedSearch } = await import('../src/models/SavedSearch.js');
const { AuditLog } = await import('../src/models/AuditLog.js');
const { deliverPendingNotifications } = await import('../src/lib/notifications.js');
const { queueInterviewReminders, reconcileInterviewApplications } =
  await import('../src/lib/interviews.js');
const { processSavedSearches, migratePublishedDates } = await import('../src/lib/discovery.js');
const origin = 'http://localhost:5173',
  password = 'TestPassword123!';
const write = (agent, method, url, body) => agent[method](url).set('Origin', origin).send(body);
let mongo,
  owner,
  manager,
  outsider,
  candidate,
  second,
  cold,
  admin,
  ownerUser,
  managerUser,
  outsiderUser,
  candidateUser,
  secondUser,
  coldUser,
  adminUser;
let company,
  job,
  application,
  secondApplication,
  noteId,
  managerNote,
  interviewId,
  threadId,
  managerThreadId,
  firstMessage,
  replyMessage,
  reportId,
  saved,
  alertJob,
  strongJob,
  weakJob;
const coverLetter =
  'I enjoy building useful, accessible software and would like to contribute my experience and curiosity to this collaborative team.';
const hours = (n) => new Date(Date.now() + n * 3600000).toISOString();
const schedule = (startAt = hours(24), extra = {}) => ({
  title: 'Engineering conversation',
  startAt,
  duration: 30,
  timezone: 'Asia/Dhaka',
  mode: 'video',
  meetingUrl: 'https://meet.example.com/interview',
  location: '',
  instructions: 'Please bring your project questions.',
  ...extra,
});
const searchData = (name, criteria = {}, extra = {}) => ({
  name,
  criteria: { q: 'React', location: 'Dhaka', workMode: 'Remote', ...criteria },
  enabled: true,
  ...extra,
});
async function createJob(title, overrides = {}) {
  const response = await write(owner, 'post', '/api/jobs', {
    title,
    company: company.name,
    companyId: company._id,
    category: 'Engineering',
    type: 'Full-time',
    workMode: 'Remote',
    experience: 'Entry level',
    salaryMin: 30000,
    salaryMax: 70000,
    currency: 'BDT',
    salaryPeriod: 'month',
    location: 'Dhaka',
    description:
      'Build thoughtful, accessible web applications with a supportive engineering team that values clarity, collaboration and reliable software.',
    responsibilities: ['Build accessible web interfaces and improve customer workflows.'],
    requirements: ['Practical experience with JavaScript and modern web development.'],
    benefits: ['Learning budget'],
    skills: ['React', 'JavaScript'],
    deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    ...overrides,
  }).expect(201);
  return response.body.job;
}
async function apply(agent, id) {
  return (
    await write(agent, 'post', '/api/applications/' + id, {
      coverLetter,
      resumeUrl: 'https://example.com/cv.pdf',
    }).expect(201)
  ).body.application;
}
async function freshInterview(start = hours(48), agent = owner, appId = application._id) {
  return (
    await write(agent, 'post', '/api/interviews', {
      applicationId: appId,
      ...schedule(start),
    }).expect(201)
  ).body.interview;
}
function send(agent, id, text, clientId = randomUUID()) {
  return write(agent, 'post', '/api/messaging/' + id + '/messages', { text, clientId });
}
before(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { version: '7.0.24' },
    instance: {
      args: [
        '--wiredTigerCacheSizeGB',
        '0.25',
        '--nounixsocket',
        '--setParameter',
        'diagnosticDataCollectionEnabled=false',
      ],
    },
  });
  await connectDatabase(mongo.getUri('nexthire_v13_test'));
  const hash = await bcrypt.hash(password, 10);
  const people = await Promise.all(
    [
      [
        'Hiring Owner',
        'owner',
        'recruiter',
        { company: 'Together Studio', recruiterVerification: { status: 'verified' } },
      ],
      ['Hiring Manager', 'manager', 'recruiter', { company: 'Together Studio' }],
      ['Other Recruiter', 'outsider', 'recruiter', { company: 'Elsewhere Studio' }],
      [
        'Amina Rahman',
        'amina',
        'candidate',
        {
          skills: ['React'],
          location: 'Dhaka',
          candidateProfile: { projects: [{ title: 'API project', technologies: ['Node.js'] }] },
        },
      ],
      ['Bashir Ahmed', 'bashir', 'candidate', { skills: ['Python'] }],
      ['New Candidate', 'cold', 'candidate', {}],
      ['Administrator', 'admin', 'admin', {}],
    ].map(([name, email, role, extra]) =>
      User.create({ name, email: email + '@v13.test', role, passwordHash: hash, ...extra }),
    ),
  );
  [ownerUser, managerUser, outsiderUser, candidateUser, secondUser, coldUser, adminUser] = people;
  [owner, manager, outsider, candidate, second, cold, admin] = await Promise.all(
    people.map(async (user) => {
      const agent = request.agent(app);
      await write(agent, 'post', '/api/auth/login', { email: user.email, password }).expect(200);
      return agent;
    }),
  );
  company = (await owner.get('/api/companies/mine').expect(200)).body.companies[0];
  const invitation = await write(owner, 'post', '/api/companies/' + company._id + '/invitations', {
    email: managerUser.email,
    role: 'manager',
  }).expect(201);
  const token = new URL(invitation.body.inviteUrl).hash.split('token=')[1];
  await write(manager, 'post', '/api/companies/invitations/accept', { token }).expect(200);
  job = await createJob('React Application Workspace');
  application = await apply(candidate, job._id);
  secondApplication = await apply(second, job._id);
});
after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

test('private notes are author-only and never enter a candidate application or status history', async () => {
  const response = await write(
    owner,
    'post',
    '/api/hiring/applications/' + application._id + '/notes',
    { text: 'Private: ask about the API project.' },
  ).expect(201);
  noteId = response.body.note._id;
  managerNote = (
    await write(manager, 'post', '/api/hiring/applications/' + application._id + '/notes', {
      text: 'Manager-only assessment.',
    }).expect(201)
  ).body.note;
  const own = (
    await owner.get('/api/hiring/applications/' + application._id + '/notes').expect(200)
  ).body;
  assert.equal(own.notes.length, 1);
  assert.equal(own.notes[0]._id, noteId);
  const managers = (
    await manager.get('/api/hiring/applications/' + application._id + '/notes').expect(200)
  ).body.notes;
  assert.equal(managers.length, 1);
  assert.equal(managers[0]._id, managerNote._id);
  const visible = await candidate.get('/api/dashboard/applications').expect(200);
  assert.ok(!JSON.stringify(visible.body).includes('Private: ask'));
  assert.ok(
    !(await Application.findById(application._id)).history.some((event) =>
      event.note.includes('Private:'),
    ),
  );
});
test('notes reject candidates, other hiring teams, forged authors and stale edits', async () => {
  await candidate.get('/api/hiring/applications/' + application._id + '/notes').expect(403);
  await outsider.get('/api/hiring/applications/' + application._id + '/notes').expect(403);
  await write(owner, 'post', '/api/hiring/applications/' + application._id + '/notes', {
    text: 'Forged author',
    author: candidateUser._id,
  }).expect(400);
  await write(manager, 'put', '/api/hiring/notes/' + noteId, {
    text: 'Other author edit',
    revision: 0,
  }).expect(404);
  await write(owner, 'put', '/api/hiring/notes/' + noteId, {
    text: 'Updated private review.',
    revision: 0,
  }).expect(200);
  await write(owner, 'put', '/api/hiring/notes/' + noteId, {
    text: 'Stale overwrite',
    revision: 0,
  }).expect(409);
});
test('private-note deletion checks the current author and hiring permissions', async () => {
  const temp = (
    await write(owner, 'post', '/api/hiring/applications/' + application._id + '/notes', {
      text: 'Temporary review note',
    }).expect(201)
  ).body.note;
  await write(manager, 'delete', '/api/hiring/notes/' + temp._id).expect(404);
  await write(owner, 'delete', '/api/hiring/notes/' + temp._id).expect(200);
  assert.equal(await HiringNote.exists({ _id: temp._id }), null);
});
test('board stage queries retain correct counts, filters and existing transition rules', async () => {
  await write(manager, 'patch', '/api/applications/' + secondApplication._id + '/status', {
    status: 'shortlisted',
  }).expect(200);
  const result = (
    await manager
      .get('/api/jobs/' + job._id + '/applicants?status=shortlisted&skills=Python&limit=1')
      .expect(200)
  ).body;
  assert.equal(result.pagination.total, 1);
  assert.equal(result.statusCounts.shortlisted, 1);
  assert.equal(result.applications[0]._id, secondApplication._id);
  assert.deepEqual(result.applications[0].allowedStatuses, ['hired', 'rejected']);
  await write(manager, 'patch', '/api/applications/' + secondApplication._id + '/status', {
    status: 'reviewing',
  }).expect(409);
});
test('interview invitations persist timezone, schedule, joining instructions and history', async () => {
  const item = await freshInterview(hours(24));
  interviewId = item._id;
  assert.equal(item.status, 'invited');
  assert.equal(item.timezone, 'Asia/Dhaka');
  assert.equal(item.revision, 0);
  assert.equal(new Date(item.endAt) - new Date(item.startAt), 30 * 60000);
  assert.equal(item.history[0].action, 'invited');
  assert.equal(item.history[0].actor._id, String(ownerUser._id));
  assert.ok(
    await Notification.exists({
      recipient: candidateUser._id,
      group: 'interviews',
      'context.interview': item._id,
    }),
  );
});
test('interview creation rejects wrong roles, outside reviewers, invalid times and unsafe links', async () => {
  await write(candidate, 'post', '/api/interviews', {
    applicationId: application._id,
    ...schedule(hours(25)),
  }).expect(403);
  await write(outsider, 'post', '/api/interviews', {
    applicationId: application._id,
    ...schedule(hours(25)),
  }).expect(403);
  for (const extra of [
    { meetingUrl: 'http://example.com/join' },
    { timezone: 'Fake/Timezone' },
    { duration: 3 },
    { startAt: hours(-1) },
    { candidate: String(secondUser._id) },
  ]) {
    await write(owner, 'post', '/api/interviews', {
      applicationId: application._id,
      ...schedule(hours(25)),
      ...extra,
    }).expect(400);
  }
});
test('interview overlap checks reserve both the candidate and the organiser', async () => {
  const current = await Interview.findById(interviewId);
  const overlapping = new Date(current.startAt.getTime() + 10 * 60000).toISOString();
  await write(owner, 'post', '/api/interviews', {
    applicationId: secondApplication._id,
    ...schedule(overlapping),
  }).expect(409);
  await write(manager, 'post', '/api/interviews', {
    applicationId: application._id,
    ...schedule(overlapping),
  }).expect(409);
});
test('concurrent overlapping interview invitations commit only one schedule', async () => {
  const before = await Interview.countDocuments();
  const body = { applicationId: application._id, ...schedule(hours(96)) };
  const results = await Promise.all([
    write(owner, 'post', '/api/interviews', body),
    write(owner, 'post', '/api/interviews', body),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal(await Interview.countDocuments(), before + 1);
});
test('interview lists and details are limited to the candidate and current hiring reviewers', async () => {
  await outsider.get('/api/interviews/' + interviewId).expect(403);
  await second.get('/api/interviews/' + interviewId).expect(403);
  const mine = (await candidate.get('/api/interviews?scope=all').expect(200)).body.interviews;
  assert.ok(mine.some((item) => item._id === interviewId));
  assert.ok(mine.every((item) => item.candidate._id === String(candidateUser._id)));
  await second.get('/api/interviews?application=' + application._id).expect(403);
  await manager.get('/api/interviews/' + interviewId).expect(200);
});
test('only the invited candidate can accept and stale responses cannot overwrite a newer plan', async () => {
  await write(owner, 'patch', '/api/interviews/' + interviewId + '/respond', {
    revision: 0,
    action: 'accept',
  }).expect(403);
  await write(second, 'patch', '/api/interviews/' + interviewId + '/respond', {
    revision: 0,
    action: 'accept',
  }).expect(403);
  const accepted = (
    await write(candidate, 'patch', '/api/interviews/' + interviewId + '/respond', {
      revision: 0,
      action: 'accept',
    }).expect(200)
  ).body.interview;
  assert.equal(accepted.status, 'accepted');
  assert.equal(accepted.revision, 1);
  await write(candidate, 'patch', '/api/interviews/' + interviewId + '/respond', {
    revision: 0,
    action: 'decline',
  }).expect(409);
});
test('reschedule requests preserve the reserved time until a revised invitation is sent and accepted', async () => {
  const original = await Interview.findById(interviewId),
    proposed = hours(30);
  const requestResult = (
    await write(candidate, 'patch', '/api/interviews/' + interviewId + '/respond', {
      revision: 1,
      action: 'request_reschedule',
      proposal: {
        startAt: proposed,
        timezone: 'Asia/Dhaka',
        note: 'I have a class at the original time.',
      },
    }).expect(200)
  ).body.interview;
  assert.equal(requestResult.status, 'reschedule_requested');
  await write(candidate, 'patch', '/api/interviews/' + interviewId + '/respond', {
    revision: 2,
    action: 'request_reschedule',
    proposal: {
      startAt: proposed,
      timezone: 'Asia/Dhaka',
      note: 'A duplicate pending time request.',
    },
  }).expect(409);
  assert.equal(new Date(requestResult.startAt).getTime(), original.startAt.getTime());
  const revised = (
    await write(manager, 'patch', '/api/interviews/' + interviewId + '/schedule', {
      revision: 2,
      ...schedule(proposed),
    }).expect(200)
  ).body.interview;
  assert.equal(revised.status, 'invited');
  assert.equal(revised.organizer._id, String(managerUser._id));
  assert.equal(revised.revision, 3);
  await write(candidate, 'patch', '/api/interviews/' + interviewId + '/respond', {
    revision: 1,
    action: 'accept',
  }).expect(409);
  const accepted = (
    await write(candidate, 'patch', '/api/interviews/' + interviewId + '/respond', {
      revision: 3,
      action: 'accept',
    }).expect(200)
  ).body.interview;
  assert.equal(accepted.status, 'accepted');
  assert.equal(accepted.revision, 4);
});
test('cancellation is recorded once and closes further candidate actions', async () => {
  const result = (
    await write(manager, 'patch', '/api/interviews/' + interviewId + '/close', {
      revision: 4,
      action: 'cancel',
      note: 'The team needs a different interview round.',
    }).expect(200)
  ).body.interview;
  assert.equal(result.status, 'cancelled');
  assert.equal(result.history.at(-1).action, 'cancelled');
  await write(candidate, 'patch', '/api/interviews/' + interviewId + '/respond', {
    revision: 5,
    action: 'accept',
  }).expect(409);
  await write(manager, 'patch', '/api/interviews/' + interviewId + '/close', {
    revision: 5,
    action: 'cancel',
    note: 'Repeated cancellation.',
  }).expect(409);
});
test('due interview reminders are persisted once and stale cancelled reminders are not emailed', async () => {
  const item = await freshInterview(hours(2));
  await Interview.updateOne(
    { _id: item._id },
    { $set: { reminderAt: new Date(Date.now() - 1000) } },
  );
  await queueInterviewReminders();
  await queueInterviewReminders();
  const reminders = await Notification.find({
    'context.interview': item._id,
    'context.reminder': true,
  });
  assert.equal(
    reminders.filter((record) => String(record.recipient) === String(candidateUser._id)).length,
    1,
  );
  await write(owner, 'patch', '/api/interviews/' + item._id + '/close', {
    revision: 0,
    action: 'cancel',
    note: 'Round no longer needed.',
  }).expect(200);
  await deliverPendingNotifications({ limit: 200 });
  const record = await Notification.findById(
    reminders.find((record) => String(record.recipient) === String(candidateUser._id))._id,
  );
  assert.equal(record.email.status, 'disabled');
});
test('new email preferences retain old choices and keep interview activity in the inbox', async () => {
  await write(candidate, 'put', '/api/notifications/preferences', {
    applicationEmails: false,
    connectionEmails: true,
  }).expect(200);
  await write(candidate, 'put', '/api/notifications/preferences', {
    interviewEmails: false,
    messageEmails: false,
    jobAlertEmails: false,
  }).expect(200);
  const value = (await candidate.get('/api/notifications/preferences').expect(200)).body
    .preferences;
  assert.equal(value.applicationEmails, false);
  assert.equal(value.connectionEmails, true);
  assert.equal(value.interviewEmails, false);
  assert.equal(value.messageEmails, false);
  assert.equal(value.jobAlertEmails, false);
  const item = await freshInterview(hours(50));
  const record = await Notification.findOne({
    recipient: candidateUser._id,
    'context.interview': item._id,
  });
  assert.equal(record.email.status, 'disabled');
  assert.equal(record.group, 'interviews');
});
test('application conversations are idempotent and each reviewer has a separate private thread', async () => {
  const first = (
    await write(owner, 'post', '/api/messaging', { applicationId: application._id }).expect(200)
  ).body.conversation;
  threadId = first._id;
  assert.equal(
    (
      await write(candidate, 'post', '/api/messaging', { applicationId: application._id }).expect(
        200,
      )
    ).body.conversation._id,
    threadId,
  );
  managerThreadId = (
    await write(manager, 'post', '/api/messaging', { applicationId: application._id }).expect(200)
  ).body.conversation._id;
  assert.notEqual(threadId, managerThreadId);
  assert.equal(await Conversation.countDocuments({ application: application._id }), 2);
});
test('unrelated users and nonparticipants cannot create, list or read an application conversation', async () => {
  await write(outsider, 'post', '/api/messaging', { applicationId: application._id }).expect(403);
  await write(second, 'post', '/api/messaging', { applicationId: application._id }).expect(403);
  await outsider.get('/api/messaging/' + threadId).expect(403);
  await manager.get('/api/messaging/' + threadId + '/messages').expect(403);
  assert.equal((await outsider.get('/api/messaging').expect(200)).body.conversations.length, 0);
  await request(app).get('/api/messaging').expect(401);
});
test('messages persist plain text and retrying a client message does not duplicate it or its notification', async () => {
  firstMessage = (
    await send(
      owner,
      threadId,
      'Hello Amina. Let us talk about your <project> & experience.',
    ).expect(201)
  ).body.message;
  const clientId = randomUUID(),
    body = { text: 'Thank you. I am available to discuss the role.', clientId };
  replyMessage = (
    await write(candidate, 'post', '/api/messaging/' + threadId + '/messages', body).expect(201)
  ).body.message;
  const replay = await write(
    candidate,
    'post',
    '/api/messaging/' + threadId + '/messages',
    body,
  ).expect(200);
  assert.equal(replay.body.message._id, replyMessage._id);
  await write(candidate, 'post', '/api/messaging/' + threadId + '/messages', {
    ...body,
    text: 'Different text with the same reference',
  }).expect(409);
  assert.equal(await Message.countDocuments({ conversation: threadId }), 2);
  assert.equal(await Notification.countDocuments({ eventKey: 'message:' + replyMessage._id }), 1);
  const inbox = (await candidate.get('/api/messaging/' + threadId + '/messages').expect(200)).body
    .messages;
  assert.equal(inbox[0].text, 'Hello Amina. Let us talk about your <project> & experience.');
});
test('conversation read markers and unread counts are isolated and cannot use foreign message cursors', async () => {
  const before = (await candidate.get('/api/messaging/' + threadId).expect(200)).body.conversation;
  assert.equal(before.unread, 1);
  await write(candidate, 'post', '/api/messaging/' + threadId + '/read', {
    through: replyMessage._id,
  }).expect(200);
  assert.equal(
    (await candidate.get('/api/messaging/' + threadId).expect(200)).body.conversation.unread,
    0,
  );
  assert.ok(
    (
      await Notification.findOne({
        eventKey: 'message:' + firstMessage._id,
        recipient: candidateUser._id,
      })
    ).readAt,
  );
  assert.equal(
    (await owner.get('/api/messaging/' + threadId).expect(200)).body.conversation.unread,
    1,
  );
  const foreign = (
    await send(manager, managerThreadId, 'A separate reviewer conversation.').expect(201)
  ).body.message;
  await write(candidate, 'post', '/api/messaging/' + threadId + '/read', {
    through: foreign._id,
  }).expect(400);
});
test('message pagination handles equal timestamps without missing or repeating messages', async () => {
  const stamp = new Date();
  await Message.insertMany(
    Array.from({ length: 8 }, (_, i) => ({
      conversation: threadId,
      sender: ownerUser._id,
      text: 'History line ' + i,
      clientId: randomUUID(),
      createdAt: stamp,
      updatedAt: stamp,
    })),
  );
  let cursor = '',
    ids = [];
  for (let page = 0; page < 10; page++) {
    const response = (
      await candidate
        .get(
          '/api/messaging/' + threadId + '/messages?limit=3' + (cursor ? '&before=' + cursor : ''),
        )
        .expect(200)
    ).body;
    ids.push(...response.messages.map((message) => message._id));
    cursor = response.nextBefore;
    if (!cursor) break;
  }
  assert.equal(new Set(ids).size, await Message.countDocuments({ conversation: threadId }));
  assert.equal(ids.length, new Set(ids).size);
});
test('read markers retain an unseen message created at the same timestamp', async () => {
  const newest = await Message.findOne({ conversation: threadId }).sort({ createdAt: -1, _id: -1 });
  await write(candidate, 'post', '/api/messaging/' + threadId + '/read', {
    through: String(newest._id),
  }).expect(200);
  await Message.create({
    conversation: threadId,
    sender: ownerUser._id,
    text: 'A same-millisecond reply.',
    clientId: randomUUID(),
    createdAt: newest.createdAt,
    updatedAt: newest.createdAt,
  });
  assert.equal(
    (await candidate.get('/api/messaging/' + threadId).expect(200)).body.conversation.unread,
    1,
  );
});

test('blocking stops sends in both directions and disables pending conversation emails', async () => {
  await write(candidate, 'patch', '/api/messaging/' + threadId + '/block', {
    blocked: true,
  }).expect(200);
  await send(owner, threadId, 'This must not send.').expect(409);
  await send(candidate, threadId, 'This must not send either.').expect(409);
  await candidate.get('/api/messaging/' + threadId + '/messages').expect(200);
  await deliverPendingNotifications({ limit: 200 });
  assert.equal(
    (await Notification.findOne({ eventKey: 'message:' + replyMessage._id })).email.status,
    'disabled',
  );
  await write(owner, 'patch', '/api/messaging/' + threadId + '/block', { blocked: true }).expect(
    200,
  );
  await write(candidate, 'patch', '/api/messaging/' + threadId + '/block', {
    blocked: false,
  }).expect(200);
  assert.equal(
    (await candidate.get('/api/messaging/' + threadId).expect(200)).body.conversation.canSend,
    false,
  );
  await write(owner, 'patch', '/api/messaging/' + threadId + '/block', { blocked: false }).expect(
    200,
  );
  assert.equal(
    (await candidate.get('/api/messaging/' + threadId).expect(200)).body.conversation.canSend,
    true,
  );
});
test('message reports include only received messages and stay private from the other participant', async () => {
  await write(candidate, 'post', '/api/messaging/' + threadId + '/report', {
    messageId: replyMessage._id,
    reason: 'other',
    details: 'Cannot report my own reply.',
  }).expect(400);
  const response = await write(candidate, 'post', '/api/messaging/' + threadId + '/report', {
    messageId: firstMessage._id,
    reason: 'other',
    details: 'Please review this received message in context.',
  }).expect(201);
  reportId = response.body.report._id;
  await write(candidate, 'post', '/api/messaging/' + threadId + '/report', {
    messageId: firstMessage._id,
    reason: 'other',
    details: 'Duplicate report should not be created.',
  }).expect(409);
  await owner.get('/api/messaging/reports').expect(403);
  assert.ok(
    !JSON.stringify((await owner.get('/api/messaging/' + threadId).expect(200)).body).includes(
      'reporter',
    ),
  );
});
test('administrators can review reported content and persist a single audited decision', async () => {
  const report = (
    await admin.get('/api/messaging/reports?status=open').expect(200)
  ).body.reports.find((item) => item._id === reportId);
  assert.equal(report.message.text, firstMessage.text);
  assert.equal(report.message.sender.name, ownerUser.name);
  assert.ok(!JSON.stringify(report).includes('Updated private review.'));
  await write(candidate, 'patch', '/api/messaging/reports/' + reportId, {
    status: 'resolved',
    adminNote: 'Reviewed the report with the supplied context.',
  }).expect(403);
  await write(admin, 'patch', '/api/messaging/reports/' + reportId, {
    status: 'resolved',
    adminNote: 'Reviewed the report with the supplied context.',
  }).expect(200);
  await write(admin, 'patch', '/api/messaging/reports/' + reportId, {
    status: 'dismissed',
    adminNote: 'A second decision must fail.',
  }).expect(409);
  assert.ok(await AuditLog.exists({ action: 'message_report.resolved', target: reportId }));
  assert.equal((await MessageReport.findById(reportId)).status, 'resolved');
});
test('saved searches preserve existing job filters and are private to their owner', async () => {
  saved = (
    await write(
      candidate,
      'post',
      '/api/discovery/saved-searches',
      searchData('React in Dhaka'),
    ).expect(201)
  ).body.search;
  assert.equal(saved.enabled, true);
  assert.equal(saved.criteria.workMode, 'Remote');
  assert.equal(saved.revision, 0);
  assert.equal(
    (await candidate.get('/api/discovery/saved-searches').expect(200)).body.searches.length,
    1,
  );
  assert.equal(
    (await second.get('/api/discovery/saved-searches').expect(200)).body.searches.length,
    0,
  );
  await write(second, 'put', '/api/discovery/saved-searches/' + saved._id, {
    ...searchData('Cannot edit'),
    revision: 0,
  }).expect(409);
  await write(second, 'delete', '/api/discovery/saved-searches/' + saved._id).expect(404);
  await owner.get('/api/discovery/saved-searches').expect(403);
});
test('saved searches reject duplicate names, operator injection and filters outside the current job-search contract', async () => {
  await write(
    candidate,
    'post',
    '/api/discovery/saved-searches',
    searchData('REACT IN DHAKA'),
  ).expect(409);
  for (const criteria of [
    { q: { $ne: '' } },
    { category: 'Invented' },
    { salaryMin: 1000 },
    { sort: 'salary', currency: '' },
  ]) {
    await write(
      candidate,
      'post',
      '/api/discovery/saved-searches',
      searchData('Invalid query', criteria),
    ).expect(400);
  }
});
test('job-alert checks skip pre-existing jobs and emit each newly published match once', async () => {
  await processSavedSearches();
  assert.equal(await Notification.countDocuments({ 'context.savedSearch': saved._id }), 0);
  alertJob = await createJob('React New Alert Opportunity');
  await createJob('Python New Opportunity', { skills: ['Python'], location: 'London' });
  await SavedSearch.updateOne({ _id: saved._id }, { $set: { lastCheckedAt: null } });
  await processSavedSearches({ now: new Date(Date.now() + 1000) });
  await processSavedSearches({ now: new Date(Date.now() + 2000) });
  const records = await Notification.find({ 'context.savedSearch': saved._id });
  assert.equal(records.length, 1);
  assert.equal(String(records[0].context.job), alertJob._id);
  assert.equal(records[0].email.status, 'disabled');
});
test('pause and edit stop old pending alerts and resume only with future matches', async () => {
  const current = await SavedSearch.findById(saved._id);
  const paused = (
    await write(candidate, 'put', '/api/discovery/saved-searches/' + saved._id, {
      ...searchData('React in Dhaka', {}, { enabled: false }),
      revision: current.revision,
    }).expect(200)
  ).body.search;
  await createJob('React While Paused');
  await processSavedSearches({ now: new Date(Date.now() + 1000) });
  assert.equal(await Notification.countDocuments({ 'context.savedSearch': saved._id }), 1);
  await write(candidate, 'put', '/api/discovery/saved-searches/' + saved._id, {
    ...searchData('React in Dhaka'),
    revision: 0,
  }).expect(409);
  saved = (
    await write(candidate, 'put', '/api/discovery/saved-searches/' + saved._id, {
      ...searchData('React in Dhaka'),
      revision: paused.revision,
    }).expect(200)
  ).body.search;
  await processSavedSearches({ now: new Date(Date.now() + 1000) });
  assert.equal(await Notification.countDocuments({ 'context.savedSearch': saved._id }), 1);
});
test('pending job alerts are rechecked against search state and job visibility before email delivery', async () => {
  await write(candidate, 'put', '/api/notifications/preferences', { jobAlertEmails: true }).expect(
    200,
  );
  const item = await createJob('React Pending Email Check');
  await SavedSearch.updateOne({ _id: saved._id }, { $set: { lastCheckedAt: null } });
  await processSavedSearches({ now: new Date(Date.now() + 1000) });
  const record = await Notification.findOne({
    'context.savedSearch': saved._id,
    'context.job': item._id,
  });
  assert.equal(record.email.status, 'pending');
  await Job.updateOne({ _id: item._id }, { $set: { moderationStatus: 'hidden' } });
  await deliverPendingNotifications({ limit: 200 });
  assert.equal((await Notification.findById(record._id)).email.status, 'disabled');
});
test('a pending job gets its first publication time on approval and can trigger a saved-search alert', async () => {
  const pending = await createJob('React Pending Moderation Alert');
  await Job.updateOne(
    { _id: pending._id },
    { $set: { moderationStatus: 'pending' }, $unset: { publishedAt: 1 } },
  );
  await write(admin, 'patch', '/api/admin/jobs/' + pending._id, {
    moderationStatus: 'approved',
  }).expect(200);
  const approved = await Job.findById(pending._id);
  assert.ok(approved.publishedAt);
  await SavedSearch.updateOne({ _id: saved._id }, { $set: { lastCheckedAt: null } });
  await processSavedSearches({ now: new Date(Date.now() + 1000) });
  assert.ok(
    await Notification.exists({ 'context.savedSearch': saved._id, 'context.job': pending._id }),
  );
});
test('a new closed job is not treated as published until it first opens', async () => {
  const item = await createJob('React Closed Before Publication', { status: 'closed' });
  assert.equal((await Job.findById(item._id)).publishedAt, undefined);
  const criteria = searchData('First Open Only', { q: 'Closed Before Publication' });
  const savedQuery = (
    await write(candidate, 'post', '/api/discovery/saved-searches', criteria).expect(201)
  ).body.search;
  await write(owner, 'put', '/api/jobs/' + item._id, {
    ...item,
    deadline: item.deadline.slice(0, 10),
    status: 'open',
  }).expect(200);
  assert.ok((await Job.findById(item._id)).publishedAt);
  await processSavedSearches({ now: new Date(Date.now() + 1000) });
  assert.ok(
    await Notification.exists({ 'context.savedSearch': savedQuery._id, 'context.job': item._id }),
  );
});

test('saved-search quota remains bounded when two creates race for the final slot', async () => {
  for (let i = 0; i < 19; i++)
    await write(
      cold,
      'post',
      '/api/discovery/saved-searches',
      searchData('Cold search ' + i, {}, { enabled: false }),
    ).expect(201);
  const results = await Promise.all([
    write(
      cold,
      'post',
      '/api/discovery/saved-searches',
      searchData('Final slot A', {}, { enabled: false }),
    ),
    write(
      cold,
      'post',
      '/api/discovery/saved-searches',
      searchData('Final slot B', {}, { enabled: false }),
    ),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal(await SavedSearch.countDocuments({ owner: coldUser._id }), 20);
});
test('recommendations rank profile and project skill matches and exclude already-applied or unavailable jobs', async () => {
  strongJob = await createJob('Recommended React Node Role', { skills: ['React', 'Node.js'] });
  weakJob = await createJob('Unrelated Ruby Role', { skills: ['Ruby'], location: 'London' });
  const hidden = await createJob('Hidden React Node Role', { skills: ['React', 'Node.js'] });
  const closed = await createJob('Closed React Node Role', { skills: ['React', 'Node.js'] });
  const expired = await createJob('Expired React Node Role', { skills: ['React', 'Node.js'] });
  await Job.updateOne({ _id: hidden._id }, { $set: { moderationStatus: 'hidden' } });
  await Job.updateOne({ _id: closed._id }, { $set: { status: 'closed' } });
  await Job.updateOne(
    { _id: expired._id },
    { $set: { deadline: new Date(Date.now() - 2 * 86400000) } },
  );
  const response = (await candidate.get('/api/discovery/recommendations?limit=50').expect(200))
    .body;
  const ids = response.jobs.map((item) => item._id);
  assert.equal(response.personalized, true);
  assert.equal(ids[0], strongJob._id);
  for (const id of [job._id, hidden._id, closed._id, expired._id]) assert.ok(!ids.includes(id));
  assert.ok(!ids.includes(weakJob._id), 'Unrelated skills must not fill the recommendation list.');
  assert.deepEqual(response.jobs[0].matchedSkills.sort(), ['Node.js', 'React']);
  assert.equal(response.jobs[0].locationMatch, true);
});
test('recommendations offer a recent-job fallback, paginate correctly and remain candidate-only', async () => {
  const response = (await cold.get('/api/discovery/recommendations?limit=2').expect(200)).body;
  assert.equal(response.personalized, false);
  assert.equal(response.jobs.length, 2);
  assert.ok(response.pagination.pages > 1);
  const secondPage = (await cold.get('/api/discovery/recommendations?limit=2&page=2').expect(200))
    .body;
  assert.ok(
    secondPage.jobs.every((item) => !response.jobs.some((first) => first._id === item._id)),
  );
  await owner.get('/api/discovery/recommendations').expect(403);
  await request(app).get('/api/discovery/recommendations').expect(401);
});
test('a profile with skills and no matching jobs gets an honest empty recommendation list', async () => {
  await User.updateOne({ _id: coldUser._id }, { $set: { skills: ['UnmatchedSpecialistSkill'] } });
  const result = (await cold.get('/api/discovery/recommendations').expect(200)).body;
  assert.equal(result.hasSkillSignals, true);
  assert.equal(result.jobs.length, 0);
  assert.equal(result.pagination.total, 0);
  await User.updateOne({ _id: coldUser._id }, { $set: { skills: [] } });
});

test('first-publication migration preserves legacy dates and is idempotent', async () => {
  const original = await Job.findById(job._id);
  await Job.updateOne({ _id: job._id }, { $unset: { publishedAt: 1 } });
  await migratePublishedDates();
  const once = await Job.findById(job._id);
  assert.equal(once.publishedAt.getTime(), original.createdAt.getTime());
  await migratePublishedDates();
  assert.equal((await Job.findById(job._id)).publishedAt.getTime(), once.publishedAt.getTime());
});
test('deleting a saved search stops its queued email and preserves the old notification record', async () => {
  const temp = (
    await write(
      candidate,
      'post',
      '/api/discovery/saved-searches',
      searchData('Delete pending alert', { q: 'Delete Alert' }),
    ).expect(201)
  ).body.search;
  const matched = await createJob('Delete Alert Matching Opportunity');
  await processSavedSearches({ now: new Date(Date.now() + 1000) });
  const record = await Notification.findOne({
    'context.savedSearch': temp._id,
    'context.job': matched._id,
  });
  assert.ok(record);
  await write(candidate, 'delete', '/api/discovery/saved-searches/' + temp._id).expect(200);
  await deliverPendingNotifications({ limit: 200 });
  assert.equal((await Notification.findById(record._id)).email.status, 'disabled');
});
test('declining an interview closes the invitation and keeps a response history', async () => {
  const item = await freshInterview(hours(115));
  const declined = (
    await write(candidate, 'patch', '/api/interviews/' + item._id + '/respond', {
      revision: 0,
      action: 'decline',
      note: 'I am unable to join this round.',
    }).expect(200)
  ).body.interview;
  assert.equal(declined.status, 'declined');
  assert.equal(declined.history.at(-1).note, 'I am unable to join this round.');
  await write(owner, 'patch', '/api/interviews/' + item._id + '/schedule', {
    revision: 1,
    ...schedule(hours(116)),
  }).expect(409);
});
test('only an ended accepted interview can be completed', async () => {
  const item = await freshInterview(hours(120));
  await write(owner, 'patch', '/api/interviews/' + item._id + '/close', {
    revision: 0,
    action: 'complete',
    note: 'Not yet accepted.',
  }).expect(409);
  await write(candidate, 'patch', '/api/interviews/' + item._id + '/respond', {
    revision: 0,
    action: 'accept',
  }).expect(200);
  await write(owner, 'patch', '/api/interviews/' + item._id + '/close', {
    revision: 1,
    action: 'complete',
    note: 'Not ended yet.',
  }).expect(409);
  await Interview.updateOne(
    { _id: item._id },
    { $set: { startAt: new Date(Date.now() - 7200000), endAt: new Date(Date.now() - 3600000) } },
  );
  const complete = (
    await write(owner, 'patch', '/api/interviews/' + item._id + '/close', {
      revision: 1,
      action: 'complete',
      note: 'Completed the conversation.',
    }).expect(200)
  ).body.interview;
  assert.equal(complete.status, 'completed');
});
test('the background reconciler repairs an interrupted final-stage interview cancellation', async () => {
  const extraJob = await createJob('Reconciliation Application Workspace');
  const process = await apply(candidate, extraJob._id);
  const item = await freshInterview(hours(130), owner, process._id);
  await Application.updateOne({ _id: process._id }, { $set: { status: 'rejected' } });
  assert.equal(await reconcileInterviewApplications(), 1);
  const repaired = await Interview.findById(item._id);
  assert.equal(repaired.status, 'cancelled');
  assert.equal(repaired.history.at(-1).actor, null);
  assert.equal(await reconcileInterviewApplications(), 0);
});

test('final application stages cancel future interviews and prevent further candidate responses', async () => {
  const item = await freshInterview(hours(140));
  await write(owner, 'patch', '/api/applications/' + application._id + '/status', {
    status: 'rejected',
    note: 'We are progressing with a different profile.',
  }).expect(200);
  const cancelled = await Interview.findById(item._id);
  assert.equal(cancelled.status, 'cancelled');
  await write(candidate, 'patch', '/api/interviews/' + item._id + '/respond', {
    revision: cancelled.revision,
    action: 'accept',
  }).expect(409);
  assert.equal(
    await Interview.countDocuments({
      application: application._id,
      status: { $in: ['invited', 'accepted', 'reschedule_requested'] },
      endAt: { $gte: new Date() },
    }),
    0,
  );
});
test('candidate withdrawal closes its interviews while retaining the original application timeline', async () => {
  const item = await freshInterview(hours(150), manager, secondApplication._id);
  await write(second, 'patch', '/api/applications/' + secondApplication._id + '/withdraw').expect(
    200,
  );
  assert.equal((await Interview.findById(item._id)).status, 'cancelled');
  const savedApplication = await Application.findById(secondApplication._id);
  assert.equal(savedApplication.history.at(-1).to, 'withdrawn');
});
test('removed team members lose notes, interview and chat access while candidate history is retained', async () => {
  await Company.updateOne({ _id: company._id }, { $pull: { members: { user: managerUser._id } } });
  await manager.get('/api/hiring/applications/' + application._id + '/notes').expect(403);
  await write(manager, 'put', '/api/hiring/notes/' + managerNote._id, {
    text: 'No longer authorised',
    revision: 0,
  }).expect(403);
  await manager.get('/api/interviews/' + interviewId).expect(403);
  await manager.get('/api/messaging/' + managerThreadId + '/messages').expect(403);
  await send(manager, managerThreadId, 'Must not send after removal.').expect(403);
  const retained = (await candidate.get('/api/messaging/' + managerThreadId).expect(200)).body
    .conversation;
  assert.equal(retained.canSend, false);
  assert.equal((await manager.get('/api/messaging').expect(200)).body.conversations.length, 0);
});
