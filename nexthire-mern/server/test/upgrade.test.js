import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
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
const { Company } = await import('../src/models/Company.js');
const { Job } = await import('../src/models/Job.js');
const { Contact } = await import('../src/models/Contact.js');
const { testOutbox } = await import('../src/lib/mail.js');
const { migrateLegacyCompanies } = await import('../src/lib/companies.js');
const origin = 'http://localhost:5173';
const write = (agent, method, path, body) => agent[method](path).set('Origin', origin).send(body);
const hash = (token) => createHash('sha256').update(token).digest('hex');
const password = 'Original123!';
let mongo,
  admin,
  adminUser,
  owner,
  ownerUser,
  manager,
  managerUser,
  teammate,
  teammateUser,
  outsider,
  outsiderUser,
  candidate,
  candidateUser,
  recovery,
  recoveryUser,
  company,
  job,
  inviteToken,
  report;
async function register(email, role, name) {
  const agent = request.agent(app);
  const result = await write(agent, 'post', '/api/auth/register', {
    name,
    email,
    password,
    role,
    company: role === 'recruiter' ? name + ' Studio' : '',
    discoverable: true,
  }).expect(201);
  return [agent, result.body.user];
}
async function login(email, pass = password) {
  const agent = request.agent(app);
  await write(agent, 'post', '/api/auth/login', { email, password: pass }).expect(200);
  return agent;
}
const jobBody = {
  title: 'Accessible Frontend Developer',
  company: 'Ignored client company',
  category: 'Engineering',
  type: 'Full-time',
  workMode: 'Remote',
  experience: 'Entry level',
  salaryMin: 30000,
  salaryMax: 60000,
  currency: 'BDT',
  salaryPeriod: 'month',
  location: 'Dhaka',
  deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  description:
    'Work with a thoughtful and collaborative team building accessible web applications for people who value useful software and clear communication.',
  responsibilities: ['Build and improve accessible web interfaces.'],
  requirements: ['Experience with JavaScript and React.'],
  benefits: ['Learning budget'],
  skills: ['React'],
};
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
  await connectDatabase(mongo.getUri('nexthire_upgrade_test'));
  adminUser = await User.create({
    name: 'Test Administrator',
    email: 'admin@test.com',
    passwordHash: await bcrypt.hash(password, 12),
    role: 'admin',
  });
  admin = await login(adminUser.email);
  [owner, ownerUser] = await register('owner@test.com', 'recruiter', 'Owner');
  [manager, managerUser] = await register('manager@test.com', 'recruiter', 'Manager');
  [teammate, teammateUser] = await register('teammate@test.com', 'recruiter', 'Teammate');
  [outsider, outsiderUser] = await register('outsider@test.com', 'recruiter', 'Outsider');
  [candidate, candidateUser] = await register('candidate@test.com', 'candidate', 'Candidate');
  [recovery, recoveryUser] = await register('recovery@test.com', 'candidate', 'Recovery');
  company = (await owner.get('/api/companies/mine').expect(200)).body.companies[0];
});
after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

test('admin role cannot be self-registered or accessed by normal users', async () => {
  await write(request(app), 'post', '/api/auth/register', {
    name: 'Attacker',
    email: 'bad@test.com',
    password,
    role: 'admin',
  }).expect(400);
  await candidate.get('/api/admin/users').expect(403);
  await request(app).get('/api/admin/summary').expect(401);
  await admin.get('/api/admin/summary').expect(200);
  await write(admin, 'patch', '/api/admin/users/' + adminUser._id + '/status', {
    status: 'suspended',
  }).expect(400);
});
test('forgot-password response is uniform and never exposes a reset token', async () => {
  const known = await write(request(app), 'post', '/api/auth/forgot-password', {
    email: recoveryUser.email,
  }).expect(200);
  const unknown = await write(request(app), 'post', '/api/auth/forgot-password', {
    email: 'unknown@test.com',
  }).expect(200);
  assert.deepEqual(known.body, unknown.body);
  assert.equal(known.body.token, undefined);
  const message = testOutbox.find(
    (mail) => mail.to === recoveryUser.email && mail.text.includes('/reset-password#token='),
  );
  assert.ok(message);
  const token = /token=([a-f0-9]{64})/.exec(message.text)[1];
  const stored = await User.findById(recoveryUser._id).select('+passwordResetHash');
  assert.equal(stored.passwordResetHash, hash(token));
  assert.notEqual(stored.passwordResetHash, token);
  const me = await recovery.get('/api/auth/me').expect(200);
  assert.equal(me.body.user.passwordResetHash, undefined);
  assert.equal(me.body.user.sessionVersion, undefined);
});
test('password reset is single-use and revokes every old session', async () => {
  const secondSession = await login(recoveryUser.email);
  const token = /token=([a-f0-9]{64})/.exec(
    testOutbox.find(
      (mail) => mail.to === recoveryUser.email && mail.text.includes('/reset-password#token='),
    ).text,
  )[1];
  await write(request(app), 'post', '/api/auth/reset-password', {
    token,
    password: 'Recovered123!',
  }).expect(200);
  await secondSession.get('/api/auth/me').expect(401);
  await recovery.get('/api/auth/me').expect(401);
  await write(request(app), 'post', '/api/auth/reset-password', {
    token,
    password: 'Replay123!',
  }).expect(400);
  await write(request(app), 'post', '/api/auth/login', {
    email: recoveryUser.email,
    password,
  }).expect(401);
  recovery = await login(recoveryUser.email, 'Recovered123!');
});
test('expired and malformed reset tokens are rejected', async () => {
  const token = randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: recoveryUser._id },
    {
      $set: { passwordResetHash: hash(token), passwordResetExpiresAt: new Date(Date.now() - 1000) },
    },
  );
  await write(request(app), 'post', '/api/auth/reset-password', {
    token,
    password: 'NewPass123!',
  }).expect(400);
  await write(request(app), 'post', '/api/auth/reset-password', {
    token: 'bad',
    password: 'NewPass123!',
  }).expect(400);
});
test('simultaneous reset requests consume exactly one token', async () => {
  const token = randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: recoveryUser._id },
    {
      $set: {
        passwordResetHash: hash(token),
        passwordResetExpiresAt: new Date(Date.now() + 60000),
      },
    },
  );
  const responses = await Promise.all([
    write(request(app), 'post', '/api/auth/reset-password', { token, password: 'Concurrent123!' }),
    write(request(app), 'post', '/api/auth/reset-password', { token, password: 'Concurrent123!' }),
  ]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 400]);
  recovery = await login(recoveryUser.email, 'Concurrent123!');
});
test('change-password requires current password and revokes another device', async () => {
  const otherDevice = await login(candidateUser.email);
  await write(candidate, 'post', '/api/auth/change-password', {
    currentPassword: 'Wrong123!',
    password: 'Changed123!',
  }).expect(400);
  await write(candidate, 'post', '/api/auth/change-password', {
    currentPassword: password,
    password: 'Changed123!',
  }).expect(200);
  await otherDevice.get('/api/auth/me').expect(401);
  candidate = await login(candidateUser.email, 'Changed123!');
});
test('company edits enforce membership and preserve public/private boundaries', async () => {
  await write(outsider, 'put', '/api/companies/' + company._id, { name: 'Stolen' }).expect(403);
  const result = await write(owner, 'put', '/api/companies/' + company._id, {
    name: 'Together Studio',
    tagline: 'Good work, together.',
    description: 'A team building accessible software.',
    industry: 'Technology',
    size: '11–50',
    website: 'https://example.com',
    location: 'Dhaka',
    benefits: ['Learning budget'],
  }).expect(200);
  company = result.body.company;
  const publicPage = await request(app)
    .get('/api/companies/' + company.slug + '/public')
    .expect(200);
  assert.equal(publicPage.body.company.members, undefined);
  assert.equal(publicPage.body.company.owner, undefined);
  assert.equal(publicPage.body.company.invitations, undefined);
});
test('unsafe or oversized company logos are rejected', async () => {
  await write(owner, 'put', '/api/companies/' + company._id, {
    name: company.name,
    logoUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
  }).expect(400);
  await write(owner, 'put', '/api/companies/' + company._id, {
    name: company.name,
    logoUrl: 'javascript:alert(1)',
  }).expect(400);
  const logoUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/hZ0AAAAASUVORK5CYII=';
  await write(owner, 'put', '/api/companies/' + company._id, {
    name: company.name,
    logoUrl,
  }).expect(200);
  const publicPage = await request(app)
    .get('/api/companies/' + company.slug + '/public')
    .expect(200);
  assert.equal(publicPage.body.company.logoUrl, logoUrl);
});
test('unverified recruiter posts await moderation and cannot be found publicly', async () => {
  const result = await write(owner, 'post', '/api/jobs', {
    ...jobBody,
    companyId: company._id,
  }).expect(201);
  job = result.body.job;
  assert.equal(job.company, company.name);
  assert.equal(job.moderationStatus, 'pending');
  await request(app)
    .get('/api/jobs/' + job._id)
    .expect(404);
  await owner.get('/api/jobs/' + job._id).expect(200);
  const listing = await request(app).get('/api/jobs').expect(200);
  assert.equal(listing.body.jobs.length, 0);
});
test('verification request and admin approval publish pending jobs', async () => {
  await write(owner, 'post', '/api/verification', {
    website: 'https://example.com',
    evidence:
      'I own the company and manage hiring. My role can be confirmed on our public team page.',
  }).expect(200);
  const queue = await admin.get('/api/admin/recruiters?verification=pending').expect(200);
  assert.equal(queue.body.items.length, 1);
  await write(candidate, 'patch', '/api/admin/recruiters/' + ownerUser._id + '/verification', {
    status: 'verified',
  }).expect(403);
  await write(admin, 'patch', '/api/admin/recruiters/' + ownerUser._id + '/verification', {
    status: 'verified',
    note: 'Company information reviewed for this test.',
  }).expect(200);
  const publicJob = await request(app)
    .get('/api/jobs/' + job._id)
    .expect(200);
  assert.equal(publicJob.body.job.recruiterVerified, true);
  const publicPeople = await request(app).get('/api/people?q=Owner').expect(200);
  assert.equal(publicPeople.body.people[0].verified, true);
  assert.equal(publicPeople.body.people[0].recruiterVerification, undefined);
});
test('company membership cannot be forged on a new job', async () => {
  await write(outsider, 'post', '/api/jobs', { ...jobBody, companyId: company._id }).expect(403);
});
test('team invitations are email-bound, private, and consumed once', async () => {
  const result = await write(owner, 'post', '/api/companies/' + company._id + '/invitations', {
    email: managerUser.email,
    role: 'manager',
  }).expect(201);
  inviteToken = new URL(result.body.inviteUrl).hash.split('token=')[1];
  await write(outsider, 'post', '/api/companies/invitations/accept', { token: inviteToken }).expect(
    400,
  );
  await write(manager, 'post', '/api/companies/invitations/accept', { token: inviteToken }).expect(
    200,
  );
  await write(manager, 'post', '/api/companies/invitations/accept', { token: inviteToken }).expect(
    400,
  );
  const team = await owner.get('/api/companies/' + company._id + '/team').expect(200);
  assert.equal(team.body.members.length, 2);
  assert.equal(JSON.stringify(team.body).includes(inviteToken), false);
});
test('manager can manage company jobs and applicants but cannot promote owners or managers', async () => {
  const edit = await write(manager, 'put', '/api/jobs/' + job._id, {
    ...jobBody,
    companyId: company._id,
    title: 'Team-managed Frontend Developer',
  }).expect(200);
  assert.equal(edit.body.job.title, 'Team-managed Frontend Developer');
  await manager.get('/api/jobs/' + job._id + '/applicants').expect(200);
  const dashboard = await manager.get('/api/dashboard/jobs').expect(200);
  assert.ok(dashboard.body.jobs.some((item) => item._id === job._id));
  await write(manager, 'post', '/api/companies/' + company._id + '/invitations', {
    email: teammateUser.email,
    role: 'manager',
  }).expect(403);
  await write(manager, 'patch', '/api/companies/' + company._id + '/members/' + ownerUser._id, {
    role: 'recruiter',
  }).expect(403);
});
test('recruiter teammate manages own jobs but not the company profile or other recruiters jobs', async () => {
  const result = await write(manager, 'post', '/api/companies/' + company._id + '/invitations', {
    email: teammateUser.email,
    role: 'recruiter',
  }).expect(201);
  const token = new URL(result.body.inviteUrl).hash.split('token=')[1];
  await write(teammate, 'post', '/api/companies/invitations/accept', { token }).expect(200);
  await write(teammate, 'put', '/api/companies/' + company._id, { name: 'Changed' }).expect(403);
  await write(teammate, 'put', '/api/jobs/' + job._id, {
    ...jobBody,
    companyId: company._id,
  }).expect(403);
  await teammate.get('/api/jobs/' + job._id + '/applicants').expect(403);
  const ownPost = await write(teammate, 'post', '/api/jobs', {
    ...jobBody,
    companyId: company._id,
  }).expect(201);
  const ownId = ownPost.body.job._id;
  await write(teammate, 'put', '/api/jobs/' + ownId, { ...jobBody, companyId: company._id }).expect(
    200,
  );
  await write(
    owner,
    'delete',
    '/api/companies/' + company._id + '/members/' + teammateUser._id,
  ).expect(200);
  await write(teammate, 'put', '/api/jobs/' + ownId, { ...jobBody, companyId: company._id }).expect(
    403,
  );
  await teammate.get('/api/jobs/' + ownId + '/applicants').expect(403);
});
test('revoked and expired invitations never grant membership', async () => {
  const result = await write(owner, 'post', '/api/companies/' + company._id + '/invitations', {
    email: outsiderUser.email,
    role: 'recruiter',
  }).expect(201);
  const token = new URL(result.body.inviteUrl).hash.split('token=')[1];
  const team = await owner.get('/api/companies/' + company._id + '/team').expect(200);
  await write(
    owner,
    'delete',
    '/api/companies/' + company._id + '/invitations/' + team.body.invitations[0]._id,
  ).expect(200);
  await write(outsider, 'post', '/api/companies/invitations/accept', { token }).expect(400);
  const expired = randomBytes(32).toString('hex');
  await Company.updateOne(
    { _id: company._id },
    {
      $push: {
        invitations: {
          email: outsiderUser.email,
          role: 'recruiter',
          tokenHash: hash(expired),
          expiresAt: new Date(Date.now() - 1000),
          invitedBy: ownerUser._id,
        },
      },
    },
  );
  await write(outsider, 'post', '/api/companies/invitations/accept', { token: expired }).expect(
    400,
  );
});
test('job reports are unique and visible only to the reporter and administrators', async () => {
  await write(candidate, 'post', '/api/jobs/' + job._id + '/report', {
    reason: 'scam',
    details: 'The posting appears to ask applicants to pay a fee before an interview.',
  }).expect(201);
  await write(candidate, 'post', '/api/jobs/' + job._id + '/report', {
    reason: 'other',
    details: 'Another duplicate report that should be rejected by the unique index.',
  }).expect(409);
  const adminReports = await admin.get('/api/admin/reports').expect(200);
  report = adminReports.body.items[0];
  const recruiterView = await owner.get('/api/jobs/' + job._id + '/report').expect(200);
  assert.equal(recruiterView.body.report, null);
  await owner.get('/api/admin/reports').expect(403);
  await write(admin, 'patch', '/api/admin/reports/' + report._id, {
    status: 'resolved',
    note: 'Reviewed and hidden pending clarification.',
    hideJob: true,
  }).expect(200);
  await request(app)
    .get('/api/jobs/' + job._id)
    .expect(404);
  const ownReport = await candidate.get('/api/jobs/' + job._id + '/report').expect(200);
  assert.equal(ownReport.body.report.status, 'resolved');
});
test('admin moderation curates featured jobs and hiding cannot be undone by recruiter edits', async () => {
  await write(owner, 'put', '/api/jobs/' + job._id, { ...jobBody, companyId: company._id }).expect(
    200,
  );
  assert.equal((await Job.findById(job._id)).moderationStatus, 'hidden');
  await write(admin, 'patch', '/api/admin/jobs/' + job._id, {
    moderationStatus: 'approved',
    featured: true,
  }).expect(200);
  const featured = await request(app).get('/api/jobs?featured=true').expect(200);
  assert.equal(featured.body.jobs[0]._id, job._id);
});
test('support replies use the configured transport and are persisted', async () => {
  const contact = await Contact.create({
    name: 'Visitor',
    email: 'visitor@test.com',
    subject: 'Need assistance',
    message: 'Please explain how I can join my company team.',
  });
  await candidate.get('/api/admin/contacts').expect(403);
  await write(admin, 'patch', '/api/admin/contacts/' + contact._id, {
    status: 'replied',
    reply: 'Please use the invitation link sent to your work email address.',
  }).expect(200);
  assert.ok(testOutbox.find((mail) => mail.to === 'visitor@test.com'));
  assert.equal((await Contact.findById(contact._id)).status, 'replied');
  await write(admin, 'patch', '/api/admin/contacts/' + contact._id, { status: 'resolved' }).expect(
    200,
  );
});
test('account suspension revokes sessions, hides posts and blocks login', async () => {
  await write(admin, 'patch', '/api/admin/users/' + ownerUser._id + '/status', {
    status: 'suspended',
  }).expect(200);
  await owner.get('/api/auth/me').expect(403);
  await write(request(app), 'post', '/api/auth/login', { email: ownerUser.email, password }).expect(
    403,
  );
  await request(app)
    .get('/api/jobs/' + job._id)
    .expect(404);
  await write(admin, 'patch', '/api/admin/users/' + ownerUser._id + '/status', {
    status: 'active',
  }).expect(200);
  await owner.get('/api/auth/me').expect(401);
  assert.equal((await Job.findById(job._id)).moderationStatus, 'hidden');
});
test('legacy company migration retains job history and is idempotent', async () => {
  const legacy = await Job.create({ ...jobBody, recruiter: outsiderUser._id });
  const otherCompanyJob = await Job.create({
    ...jobBody,
    company: 'A Different Legacy Company',
    recruiter: outsiderUser._id,
  });
  await migrateLegacyCompanies();
  const migrated = await Job.findById(legacy._id);
  assert.ok(migrated.companyId);
  const second = await Job.findById(otherCompanyJob._id);
  assert.notEqual(String(second.companyId), String(migrated.companyId));
  assert.equal((await Company.findById(second.companyId)).name, 'A Different Legacy Company');
  const count = await Company.countDocuments();
  await migrateLegacyCompanies();
  assert.equal(await Company.countDocuments(), count);
  assert.equal((await Job.findById(legacy._id)).status, 'open');
});
test('admin activity log records decisions without passwords or reset secrets', async () => {
  const result = await admin.get('/api/admin/audit').expect(200);
  assert.ok(result.body.pagination.total > 0);
  assert.equal(JSON.stringify(result.body).includes(password), false);
  assert.ok(result.body.items.some((entry) => entry.action === 'user.active'));
});

test('expired invitations are cleared before enforcing the pending invitation limit', async () => {
  const invitations = Array.from({ length: 50 }, (_, index) => ({
    email: 'expired-' + index + '@test.com',
    role: 'recruiter',
    tokenHash: hash(randomBytes(32).toString('hex')),
    expiresAt: new Date(Date.now() - 1000),
    invitedBy: ownerUser._id,
  }));
  await Company.updateOne({ _id: company._id }, { $set: { invitations } });
  await write(manager, 'post', '/api/companies/' + company._id + '/invitations', {
    email: teammateUser.email,
    role: 'recruiter',
  }).expect(201);
  const result = await manager.get('/api/companies/' + company._id + '/team').expect(200);
  assert.equal(result.body.invitations.length, 1);
  assert.equal(result.body.invitations[0].email, teammateUser.email);
});
