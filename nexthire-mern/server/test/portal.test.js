import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import bcrypt from 'bcryptjs';

process.env.NODE_ENV = 'test';
process.env.MAIL_MODE = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.CLIENT_URL = 'http://localhost:5173';
const { app } = await import('../src/app.js');
const { connectDatabase } = await import('../src/config/db.js');
const { User } = await import('../src/models/User.js');
const { Job } = await import('../src/models/Job.js');
const { Application } = await import('../src/models/Application.js');
const { Connection } = await import('../src/models/Connection.js');
const { Contact } = await import('../src/models/Contact.js');
const origin = 'http://localhost:5173';
let mongo,
  candidate,
  recruiter,
  stranger,
  candidateUser,
  recruiterUser,
  job,
  application,
  connection;
const write = (agent, method, url, data) => agent[method](url).set('Origin', origin).send(data);
const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
const jobData = {
  title: 'React Developer',
  company: 'Test Company',
  location: 'Dhaka, Bangladesh',
  category: 'Engineering',
  type: 'Full-time',
  workMode: 'Remote',
  experience: 'Entry level',
  salaryMin: 30000,
  salaryMax: 50000,
  currency: 'BDT',
  salaryPeriod: 'month',
  description:
    'A practical role for a curious developer who enjoys building accessible applications, collaborating with others, and learning continuously.',
  responsibilities: ['Build accessible React interfaces.'],
  requirements: ['Experience building projects with JavaScript.'],
  benefits: ['Learning budget'],
  skills: ['React', 'JavaScript'],
  deadline: nextMonth,
};
const applicationData = {
  coverLetter:
    'I am interested in this position because I enjoy building practical web applications and collaborating with thoughtful teams. My React projects have prepared me for this opportunity.',
  resumeUrl: 'https://example.com/resume.pdf',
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
  await connectDatabase(mongo.getUri('nexthire_test'));
  await Promise.all([
    User.init(),
    Job.init(),
    Application.init(),
    Connection.init(),
    Contact.init(),
  ]);
  candidate = request.agent(app);
  recruiter = request.agent(app);
  stranger = request.agent(app);
});
after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

test('health endpoint checks the actual database connection', async () => {
  const response = await request(app).get('/api/health').expect(200);
  assert.equal(response.body.database, 'connected');
});
test('candidate registers with a secure cookie and a hashed password', async () => {
  const response = await write(candidate, 'post', '/api/auth/register', {
    name: 'Test Candidate',
    email: 'Candidate@Test.com',
    password: 'Candidate123!',
    role: 'candidate',
    discoverable: true,
  }).expect(201);
  candidateUser = response.body.user;
  assert.equal(candidateUser.email, 'candidate@test.com');
  assert.equal(candidateUser.passwordHash, undefined);
  assert.match(response.headers['set-cookie'][0], /HttpOnly/);
  assert.match(response.headers['set-cookie'][0], /SameSite=Lax/);
  const stored = await User.findById(candidateUser._id).select('+passwordHash');
  assert.notEqual(stored.passwordHash, 'Candidate123!');
  assert.equal(await bcrypt.compare('Candidate123!', stored.passwordHash), true);
});
test('duplicate email and malformed registration are rejected', async () => {
  await write(request(app), 'post', '/api/auth/register', {
    name: 'Duplicate',
    email: 'candidate@test.com',
    password: 'Candidate123!',
    role: 'candidate',
  }).expect(409);
  await write(request(app), 'post', '/api/auth/register', {
    name: 'Recruiter',
    email: 'invalid@test.com',
    password: 'Recruiter123!',
    role: 'recruiter',
  }).expect(400);
  await write(request(app), 'post', '/api/auth/register', {
    name: 'Invalid',
    email: { $ne: '' },
    password: 'Candidate123!',
    role: 'candidate',
  }).expect(400);
});
test('recruiter accounts require a company and preserve their role', async () => {
  const response = await write(recruiter, 'post', '/api/auth/register', {
    name: 'Test Recruiter',
    email: 'recruiter@test.com',
    password: 'Recruiter123!',
    role: 'recruiter',
    company: 'Test Company',
    discoverable: true,
  }).expect(201);
  recruiterUser = response.body.user;
  await User.updateOne(
    { _id: recruiterUser._id },
    { $set: { 'recruiterVerification.status': 'verified' } },
  );
  await write(stranger, 'post', '/api/auth/register', {
    name: 'Other Recruiter',
    email: 'other@test.com',
    password: 'Recruiter123!',
    role: 'recruiter',
    company: 'Other Company',
  }).expect(201);
});
test('anonymous and candidate accounts cannot post jobs', async () => {
  await write(request(app), 'post', '/api/jobs', jobData).expect(401);
  await write(candidate, 'post', '/api/jobs', jobData).expect(403);
});
test('recruiters publish validated jobs; client cannot set featured or ownership', async () => {
  await write(recruiter, 'post', '/api/jobs', { ...jobData, salaryMax: 1 }).expect(400);
  const response = await write(recruiter, 'post', '/api/jobs', {
    ...jobData,
    featured: true,
    recruiter: candidateUser._id,
  }).expect(201);
  job = response.body.job;
  assert.equal(job.recruiter, recruiterUser._id);
  assert.equal(job.featured, false);
});
test('job list, search, filters, pagination, and details come from MongoDB', async () => {
  let response = await request(app)
    .get('/api/jobs?q=React&workMode=Remote&category=Engineering&limit=1')
    .expect(200);
  assert.equal(response.body.jobs[0]._id, job._id);
  assert.equal(response.body.pagination.total, 1);
  response = await request(app).get('/api/jobs?q=%5B').expect(200);
  assert.equal(response.body.jobs.length, 0);
  await request(app).get('/api/jobs?page=-1').expect(400);
  await request(app).get('/api/jobs?q[x]=bad').expect(200);
  await request(app).get('/api/jobs?sort=salary').expect(400);
  response = await request(app)
    .get('/api/jobs?sort=salary&currency=BDT&salaryPeriod=month')
    .expect(200);
  assert.equal(response.body.jobs.length, 1);
  response = await request(app).get(`/api/jobs/${job._id}`).expect(200);
  assert.equal(response.body.job.isOpen, true);
  await request(app).get('/api/jobs/not-an-id').expect(400);
  await request(app).get(`/api/jobs/${new mongoose.Types.ObjectId()}`).expect(404);
});
test('featured endpoint returns at most six featured open jobs', async () => {
  const featured = Array.from({ length: 8 }, (_, index) => ({
    ...jobData,
    title: `Featured ${index}`,
    recruiter: recruiterUser._id,
    featured: true,
  }));
  await Job.insertMany(featured);
  const response = await request(app).get('/api/jobs?featured=true&limit=6').expect(200);
  assert.equal(response.body.jobs.length, 6);
  assert.equal(response.body.pagination.total, 8);
  assert.ok(response.body.jobs.every((item) => item.featured));
});
test('job ownership is checked for edits, deletes, and applicant access', async () => {
  await write(stranger, 'put', `/api/jobs/${job._id}`, jobData).expect(403);
  await write(stranger, 'delete', `/api/jobs/${job._id}`).expect(403);
  await stranger.get(`/api/jobs/${job._id}/applicants`).expect(403);
  const response = await write(recruiter, 'put', `/api/jobs/${job._id}`, {
    ...jobData,
    title: 'Updated React Developer',
  }).expect(200);
  assert.equal(response.body.job.title, 'Updated React Developer');
});
test('candidate saves jobs idempotently and can remove saved jobs', async () => {
  await write(candidate, 'post', `/api/jobs/${job._id}/save`).expect(200);
  await write(candidate, 'post', `/api/jobs/${job._id}/save`).expect(200);
  let response = await candidate.get('/api/dashboard/saved').expect(200);
  assert.equal(response.body.jobs.length, 1);
  await write(candidate, 'delete', `/api/jobs/${job._id}/save`).expect(200);
  response = await candidate.get('/api/dashboard/saved').expect(200);
  assert.equal(response.body.jobs.length, 0);
});
test('only candidates can apply; invalid resumes and duplicate applications are rejected', async () => {
  await write(recruiter, 'post', `/api/applications/${job._id}`, applicationData).expect(403);
  await write(candidate, 'post', `/api/applications/${job._id}`, {
    ...applicationData,
    resumeUrl: 'javascript:alert(1)',
  }).expect(400);
  const response = await write(
    candidate,
    'post',
    `/api/applications/${job._id}`,
    applicationData,
  ).expect(201);
  application = response.body.application;
  await write(candidate, 'post', `/api/applications/${job._id}`, applicationData).expect(409);
  const dashboard = await candidate.get('/api/dashboard/applications').expect(200);
  assert.equal(dashboard.body.applications[0].job._id, job._id);
});
test('recruiter sees applicants and can update only their application statuses', async () => {
  const applicants = await recruiter.get(`/api/jobs/${job._id}/applicants`).expect(200);
  assert.equal(applicants.body.applications[0].candidate.email, 'candidate@test.com');
  assert.equal(applicants.body.applications[0].candidate.passwordHash, undefined);
  await write(stranger, 'patch', `/api/applications/${application._id}/status`, {
    status: 'hired',
  }).expect(403);
  await write(candidate, 'patch', `/api/applications/${application._id}/status`, {
    status: 'hired',
  }).expect(403);
  const response = await write(recruiter, 'patch', `/api/applications/${application._id}/status`, {
    status: 'shortlisted',
  }).expect(200);
  assert.equal(response.body.application.status, 'shortlisted');
});
test('dashboard summaries reflect submitted applications', async () => {
  const response = await candidate.get('/api/dashboard/summary').expect(200);
  assert.equal(response.body.stats.totalApplications, 1);
  assert.equal(response.body.stats.shortlisted, 1);
  const other = await recruiter.get('/api/dashboard/summary').expect(200);
  assert.equal(other.body.stats.totalApplications, 1);
});
test('profile updates cannot change role, email, or saved-job identifiers', async () => {
  const response = await write(candidate, 'put', '/api/auth/profile', {
    name: 'Updated Candidate',
    headline: 'Frontend engineer',
    location: 'Dhaka',
    bio: 'Learning React',
    company: '',
    website: '',
    resumeUrl: 'https://example.com/my-resume.pdf',
    skills: ['React'],
    discoverable: true,
    role: 'recruiter',
    email: 'someone@example.com',
    savedJobs: [job._id],
  }).expect(200);
  assert.equal(response.body.user.role, 'candidate');
  assert.equal(response.body.user.email, 'candidate@test.com');
  assert.deepEqual(response.body.user.savedJobs, []);
});
test('public profiles omit emails, resumes, saved jobs, and private accounts', async () => {
  const response = await request(app).get('/api/people').expect(200);
  assert.equal(response.body.people.length, 2);
  for (const person of response.body.people) {
    assert.equal(person.email, undefined);
    assert.equal(person.resumeUrl, undefined);
    assert.equal(person.savedJobs, undefined);
    assert.equal(person.passwordHash, undefined);
  }
});
test('network requests enforce uniqueness and recipient-only acceptance', async () => {
  await write(candidate, 'post', `/api/people/${candidateUser._id}/connect`).expect(400);
  const response = await write(
    candidate,
    'post',
    `/api/people/${recruiterUser._id}/connect`,
  ).expect(201);
  connection = response.body.connection;
  await write(recruiter, 'post', `/api/people/${candidateUser._id}/connect`).expect(409);
  await write(candidate, 'patch', `/api/people/connections/${connection._id}/accept`).expect(403);
  await write(recruiter, 'patch', `/api/people/connections/${connection._id}/accept`).expect(200);
  const list = await candidate.get('/api/people/connections').expect(200);
  assert.equal(list.body.connections[0].status, 'accepted');
  const scoped = await candidate
    .get(`/api/people/connections?with=${recruiterUser._id}&limit=50`)
    .expect(200);
  assert.equal(scoped.body.connections.length, 1);
  await candidate.get('/api/people/connections?with=not-an-id').expect(400);
  await write(stranger, 'delete', `/api/people/connections/${connection._id}`).expect(403);
  await write(candidate, 'delete', `/api/people/connections/${connection._id}`).expect(200);
});
test('foreign-origin and missing-origin authenticated changes are blocked', async () => {
  await candidate
    .post(`/api/jobs/${job._id}/save`)
    .set('Origin', 'https://untrusted.example')
    .expect(403);
  await candidate.post(`/api/jobs/${job._id}/save`).expect(403);
});
test('contact messages are validated and actually saved', async () => {
  await write(request(app), 'post', '/api/contact', {
    name: 'Me',
    email: 'me@test.com',
    subject: 'Hi',
    message: 'Short',
  }).expect(400);
  await write(request(app), 'post', '/api/contact', {
    name: 'Visitor',
    email: 'visitor@test.com',
    subject: 'A useful question',
    message: 'I would like to learn more about posting jobs on this website.',
  }).expect(201);
  assert.equal(await Contact.countDocuments(), 1);
});
test('withdrawn applications cannot be changed by recruiters', async () => {
  await write(candidate, 'patch', `/api/applications/${application._id}/withdraw`).expect(200);
  await write(recruiter, 'patch', `/api/applications/${application._id}/status`, {
    status: 'hired',
  }).expect(409);
});
test('closed and expired jobs reject new applications', async () => {
  const closed = await Job.create({ ...jobData, status: 'closed', recruiter: recruiterUser._id });
  const expired = await Job.create({
    ...jobData,
    deadline: new Date(Date.now() - 86400000),
    recruiter: recruiterUser._id,
  });
  await write(candidate, 'post', `/api/applications/${closed._id}`, applicationData).expect(409);
  await write(candidate, 'post', `/api/applications/${expired._id}`, applicationData).expect(409);
  const listing = await request(app).get('/api/jobs').expect(200);
  assert.ok(listing.body.jobs.every((item) => ![closed.id, expired.id].includes(item._id)));
});
test('deleted jobs disappear while application history is preserved', async () => {
  await write(recruiter, 'delete', `/api/jobs/${job._id}`).expect(200);
  await request(app).get(`/api/jobs/${job._id}`).expect(404);
  const history = await candidate.get('/api/dashboard/applications').expect(200);
  assert.equal(history.body.applications[0].job.status, 'deleted');
});
test('login, session restoration, and logout work without exposing credentials', async () => {
  const agent = request.agent(app);
  await write(agent, 'post', '/api/auth/login', {
    email: 'candidate@test.com',
    password: 'Wrong123!',
  }).expect(401);
  await write(agent, 'post', '/api/auth/login', {
    email: 'candidate@test.com',
    password: 'Candidate123!',
  }).expect(200);
  await agent.get('/api/auth/me').expect(200);
  await write(agent, 'post', '/api/auth/logout').expect(200);
  await agent.get('/api/auth/me').expect(401);
});
test('simultaneous application requests create exactly one record', async () => {
  const target = await Job.create({
    ...jobData,
    title: 'Concurrent Application Test',
    recruiter: recruiterUser._id,
  });
  const responses = await Promise.all([
    write(candidate, 'post', `/api/applications/${target._id}`, applicationData),
    write(candidate, 'post', `/api/applications/${target._id}`, applicationData),
  ]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
  assert.equal(
    await Application.countDocuments({ job: target._id, candidate: candidateUser._id }),
    1,
  );
});
test('demo seeding is idempotent and preserves edited/removed jobs', async () => {
  const { seedDemo } = await import('../src/seed-data.js');
  const fixture = await seedDemo();
  await Job.updateOne(
    { _id: fixture.jobs[0]._id },
    { $set: { title: 'My Edited Demo Job', status: 'deleted' } },
  );
  const before = await Promise.all([
    User.countDocuments(),
    Job.countDocuments(),
    Application.countDocuments(),
  ]);
  await seedDemo();
  const after = await Promise.all([
    User.countDocuments(),
    Job.countDocuments(),
    Application.countDocuments(),
  ]);
  assert.deepEqual(after, before);
  const preserved = await Job.findById(fixture.jobs[0]._id);
  assert.equal(preserved.title, 'My Edited Demo Job');
  assert.equal(preserved.status, 'deleted');
});
