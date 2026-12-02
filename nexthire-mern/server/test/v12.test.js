import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import sharp from 'sharp';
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
const { Notification } = await import('../src/models/Notification.js');
const { testOutbox } = await import('../src/lib/mail.js');
const { deliverPendingNotifications, notifyUsers } = await import('../src/lib/notifications.js');
const { migrateApplicationHistory } = await import('../src/lib/application-workflow.js');
const { fileCollection } = await import('../src/lib/files.js');
const origin = 'http://localhost:5173';
const password = 'TestPassword123!';
const write = (agent, method, url, body) => agent[method](url).set('Origin', origin).send(body);
const upload = (agent, kind, bytes, filename, contentType) =>
  agent
    .post('/api/files/' + kind)
    .set('Origin', origin)
    .attach('file', bytes, { filename, contentType });
const note =
  'I enjoy building useful, accessible software and would like to contribute my experience and curiosity to this collaborative team.';
const linkApplication = {
  coverLetter: note,
  resumeUrl: 'https://example.com/private-test-resume.pdf',
};
let mongo,
  owner,
  ownerUser,
  manager,
  managerUser,
  outsider,
  outsiderUser,
  candidate,
  candidateUser,
  second,
  secondUser,
  third,
  thirdUser,
  company,
  mainJob,
  mainApplication,
  originalFile,
  replacementFile,
  photo,
  imageBytes;
async function login(user) {
  const agent = request.agent(app);
  await write(agent, 'post', '/api/auth/login', { email: user.email, password }).expect(200);
  return agent;
}
async function createUser(name, email, role, extra = {}) {
  return User.create({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role,
    ...extra,
  });
}
async function createJob(title) {
  const result = await write(owner, 'post', '/api/jobs', {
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
  }).expect(201);
  return result.body.job;
}
function pdfFixture(label = 'CV') {
  const parts = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Contents 4 0 R >>',
    '<< /Length 0 >>\nstream\n\nendstream',
  ];
  let text = '%PDF-1.4\n% ' + label + '\n';
  const offsets = [0];
  for (let i = 0; i < parts.length; i++) {
    offsets.push(Buffer.byteLength(text));
    text += i + 1 + ' 0 obj\n' + parts[i] + '\nendobj\n';
  }
  const xref = Buffer.byteLength(text);
  text +=
    'xref\n0 5\n0000000000 65535 f \n' +
    offsets
      .slice(1)
      .map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n')
      .join('');
  text += 'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
  return Buffer.from(text);
}
async function updateBasics(agent, user, overrides = {}) {
  return write(agent, 'put', '/api/auth/profile', {
    name: user.name,
    headline: user.headline || '',
    location: user.location || '',
    bio: user.bio || '',
    company: user.company || '',
    website: user.website || '',
    resumeUrl: user.resumeUrl || '',
    skills: user.skills || [],
    discoverable: Boolean(user.discoverable),
    ...overrides,
  }).expect(200);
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
  await connectDatabase(mongo.getUri('nexthire_v12_test'));
  ownerUser = await createUser('Hiring Owner', 'owner@v12.test', 'recruiter', {
    company: 'Together Studio',
    recruiterVerification: { status: 'verified' },
  });
  managerUser = await createUser('Hiring Manager', 'manager@v12.test', 'recruiter', {
    company: 'Together Studio',
  });
  outsiderUser = await createUser('Other Recruiter', 'outsider@v12.test', 'recruiter', {
    company: 'Other Company',
  });
  candidateUser = await createUser('Amina Rahman', 'amina@v12.test', 'candidate', {
    skills: ['React', 'JavaScript'],
    discoverable: false,
  });
  secondUser = await createUser('Bashir Ahmed', 'bashir@v12.test', 'candidate', {
    skills: ['Python', 'SQL'],
    discoverable: true,
  });
  thirdUser = await createUser('Amina Noor', 'noor@v12.test', 'candidate', {
    skills: ['React', 'TypeScript'],
    discoverable: false,
  });
  [owner, manager, outsider, candidate, second, third] = await Promise.all(
    [ownerUser, managerUser, outsiderUser, candidateUser, secondUser, thirdUser].map(login),
  );
  company = (await owner.get('/api/companies/mine').expect(200)).body.companies[0];
  const invitation = await write(owner, 'post', '/api/companies/' + company._id + '/invitations', {
    email: managerUser.email,
    role: 'manager',
  }).expect(201);
  const token = new URL(invitation.body.inviteUrl).hash.split('token=')[1];
  await write(manager, 'post', '/api/companies/invitations/accept', { token }).expect(200);
  mainJob = await createJob('Frontend Application Workflow');
  imageBytes = await sharp({
    create: { width: 32, height: 24, channels: 3, background: '#235a43' },
  })
    .png()
    .toBuffer();
});
after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

test('CV upload uses GridFS and a private authenticated download', async () => {
  const result = await upload(
    candidate,
    'resume',
    pdfFixture('Original CV'),
    'amina-cv.pdf',
    'application/pdf',
  ).expect(201);
  originalFile = result.body.file;
  assert.equal(result.body.user.resumeFile.fileId, originalFile.fileId);
  assert.equal(originalFile.mime, 'application/pdf');
  assert.ok(
    await fileCollection().findOne({
      _id: new mongoose.Types.ObjectId(originalFile.fileId),
      'metadata.kind': 'resume',
    }),
  );
  await candidate
    .get('/api/files/' + originalFile.fileId)
    .expect(200)
    .expect('Content-Type', /application\/pdf/)
    .expect('Content-Disposition', /attachment/);
  await request(app)
    .get('/api/files/' + originalFile.fileId)
    .expect(404);
  await second.get('/api/files/' + originalFile.fileId).expect(404);
  await owner.get('/api/files/' + originalFile.fileId).expect(404);
});
test('file validation rejects fake PDFs, oversized files and wrong roles', async () => {
  await upload(
    candidate,
    'resume',
    Buffer.from('<html>not a PDF</html>'),
    'fake.pdf',
    'application/pdf',
  ).expect(400);
  await upload(
    candidate,
    'resume',
    Buffer.alloc(5 * 1024 * 1024 + 1),
    'large.pdf',
    'application/pdf',
  ).expect(413);
  await upload(owner, 'resume', pdfFixture(), 'owner.pdf', 'application/pdf').expect(403);
  await upload(request(app), 'avatar', imageBytes, 'photo.png', 'image/png').expect(401);
});
test('an application can use the uploaded CV without a public URL', async () => {
  const response = await write(candidate, 'post', '/api/applications/' + mainJob._id, {
    coverLetter: note,
    resumeFileId: originalFile.fileId,
  }).expect(201);
  mainApplication = response.body.application;
  assert.equal(mainApplication.resumeUrl, '');
  assert.equal(mainApplication.resumeFile.fileId, originalFile.fileId);
  assert.equal(mainApplication.history.length, 1);
  assert.equal(mainApplication.history[0].to, 'submitted');
  await owner.get('/api/files/' + originalFile.fileId).expect(200);
  await manager.get('/api/files/' + originalFile.fileId).expect(200);
  await outsider.get('/api/files/' + originalFile.fileId).expect(404);
});
test('another candidate cannot attach a CV they do not own', async () => {
  await write(second, 'post', '/api/applications/' + mainJob._id, {
    coverLetter: note,
    resumeFileId: originalFile.fileId,
  }).expect(400);
});
test('replacing or removing the current CV retains the application snapshot', async () => {
  const result = await upload(
    candidate,
    'resume',
    pdfFixture('Replacement CV'),
    'replacement.pdf',
    'application/pdf',
  ).expect(201);
  replacementFile = result.body.file;
  assert.notEqual(replacementFile.fileId, originalFile.fileId);
  assert.equal(
    String((await Application.findById(mainApplication._id)).resumeFile.fileId),
    originalFile.fileId,
  );
  await owner.get('/api/files/' + replacementFile.fileId).expect(404);
  await owner.get('/api/files/' + originalFile.fileId).expect(200);
  await write(candidate, 'delete', '/api/files/resume').expect(200);
  assert.equal((await User.findById(candidateUser._id)).resumeFile, undefined);
  await owner.get('/api/files/' + originalFile.fileId).expect(200);
  await candidate.get('/api/files/' + replacementFile.fileId).expect(200);
});
test('profile photos are decoded, converted to WebP and obey discovery permissions', async () => {
  const response = await upload(candidate, 'avatar', imageBytes, 'photo.png', 'image/png').expect(
    201,
  );
  photo = response.body.file;
  assert.equal(photo.mime, 'image/webp');
  await candidate
    .get('/api/files/' + photo.fileId)
    .expect(200)
    .expect('Content-Type', /image\/webp/);
  await request(app)
    .get('/api/files/' + photo.fileId)
    .expect(404);
  await second.get('/api/files/' + photo.fileId).expect(404);
  await owner.get('/api/files/' + photo.fileId).expect(200);
  await updateBasics(candidate, candidateUser, { discoverable: true });
  await request(app)
    .get('/api/files/' + photo.fileId)
    .expect(200);
});
test('fake images and SVG uploads cannot become profile photos', async () => {
  await upload(
    candidate,
    'avatar',
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    'image.png',
    'image/png',
  ).expect(400);
  await upload(candidate, 'avatar', Buffer.from('not an image'), 'image.jpg', 'image/jpeg').expect(
    400,
  );
  await upload(
    candidate,
    'avatar',
    Buffer.alloc(3 * 1024 * 1024 + 1),
    'large.jpg',
    'image/jpeg',
  ).expect(413);
});
const career = {
  education: [
    {
      institution: 'Example University',
      degree: 'BSc in Computer Science',
      fieldOfStudy: 'Software Engineering',
      startDate: '2023-01',
      current: true,
      endDate: '',
      description: 'Building software and studying computing.',
    },
  ],
  experience: [
    {
      company: 'Example Studio',
      title: 'Frontend Intern',
      startDate: '2025-01',
      endDate: '2025-07',
      current: false,
      description: 'Built accessible web interfaces.',
    },
  ],
  projects: [
    {
      title: 'Accessible Research Portal',
      description: 'A React portal for sharing university research and opportunities.',
      url: 'https://example.com/project',
      technologies: ['React', 'JavaScript'],
    },
  ],
  certifications: [
    {
      name: 'Web Foundations',
      issuer: 'Example Learning',
      issueDate: '2024-10',
      expiryDate: '',
      credentialId: 'TEST-001',
      credentialUrl: 'https://example.com/credential',
    },
  ],
};
test('career profile saves all four sections without granting protected fields', async () => {
  const result = await write(candidate, 'put', '/api/auth/candidate-profile', {
    ...career,
    role: 'admin',
    email: 'changed@test.com',
    resumeFile: { fileId: originalFile.fileId },
  }).expect(200);
  assert.equal(result.body.user.candidateProfile.education[0].institution, 'Example University');
  assert.equal(result.body.user.candidateProfile.projects[0].technologies[0], 'React');
  assert.equal(result.body.user.role, 'candidate');
  assert.equal(result.body.user.email, candidateUser.email);
  assert.equal(result.body.user.resumeFile, undefined);
  await write(owner, 'put', '/api/auth/candidate-profile', career).expect(403);
});
test('career validation rejects reversed dates, unsafe URLs and excessive entries', async () => {
  await write(candidate, 'put', '/api/auth/candidate-profile', {
    experience: [
      { company: 'Studio', title: 'Engineer', startDate: '2025-07', endDate: '2024-01' },
    ],
  }).expect(400);
  await write(candidate, 'put', '/api/auth/candidate-profile', {
    projects: [
      {
        title: 'Unsafe link',
        description: 'This project has an unsafe URL.',
        url: 'javascript:alert(1)',
      },
    ],
  }).expect(400);
  await write(candidate, 'put', '/api/auth/candidate-profile', {
    education: Array.from({ length: 11 }, () => career.education[0]),
  }).expect(400);
});
test('public profiles include opted-in career data and omit contact and CV secrets', async () => {
  const response = await request(app)
    .get('/api/people/' + candidateUser._id)
    .expect(200);
  assert.equal(
    response.body.person.candidateProfile.education[0].institution,
    'Example University',
  );
  for (const field of [
    'email',
    'resumeUrl',
    'resumeFile',
    'savedJobs',
    'passwordHash',
    'sessionVersion',
  ])
    assert.equal(response.body.person[field], undefined);
  await updateBasics(candidate, candidateUser, { discoverable: false });
  await request(app)
    .get('/api/people/' + candidateUser._id)
    .expect(404);
  await request(app)
    .get('/api/files/' + photo.fileId)
    .expect(404);
  await updateBasics(candidate, candidateUser, { discoverable: true });
});
test('hiring reviewers can inspect a private full candidate profile only for their job', async () => {
  await updateBasics(candidate, candidateUser, { discoverable: false });
  const response = await manager
    .get('/api/applications/' + mainApplication._id + '/candidate-profile')
    .expect(200);
  assert.equal(response.body.candidate.email, candidateUser.email);
  assert.equal(response.body.candidate.candidateProfile.certifications[0].name, 'Web Foundations');
  await outsider.get('/api/applications/' + mainApplication._id + '/candidate-profile').expect(403);
  await second.get('/api/applications/' + mainApplication._id + '/candidate-profile').expect(403);
  await updateBasics(candidate, candidateUser, { discoverable: true });
});
test('status rules record actor, note and time while allowing a company manager to review', async () => {
  await write(owner, 'patch', '/api/applications/' + mainApplication._id + '/status', {
    status: 'hired',
  }).expect(409);
  const review = await write(
    manager,
    'patch',
    '/api/applications/' + mainApplication._id + '/status',
    { status: 'reviewing', note: 'Your application is being reviewed by our team.' },
  ).expect(200);
  assert.equal(review.body.application.history[1].actor.name, managerUser.name);
  assert.ok(review.body.application.history[1].at);
  await write(owner, 'patch', '/api/applications/' + mainApplication._id + '/status', {
    status: 'shortlisted',
    note: 'We would like to move forward with you.',
  }).expect(200);
  await write(owner, 'patch', '/api/applications/' + mainApplication._id + '/status', {
    status: 'hired',
  }).expect(200);
  await write(owner, 'patch', '/api/applications/' + mainApplication._id + '/status', {
    status: 'reviewing',
  }).expect(409);
  await write(candidate, 'patch', '/api/applications/' + mainApplication._id + '/withdraw').expect(
    409,
  );
  const history = await candidate.get('/api/dashboard/applications').expect(200);
  const application = history.body.applications.find((item) => item._id === mainApplication._id);
  assert.deepEqual(
    application.history.map((entry) => entry.to),
    ['submitted', 'reviewing', 'shortlisted', 'hired'],
  );
  assert.deepEqual(application.allowedStatuses, []);
});
test('rejected and withdrawn applications remain terminal', async () => {
  const rejectedJob = await createJob('A Role For Rejection Rules');
  const rejected = await write(
    candidate,
    'post',
    '/api/applications/' + rejectedJob._id,
    linkApplication,
  ).expect(201);
  await write(owner, 'patch', '/api/applications/' + rejected.body.application._id + '/status', {
    status: 'rejected',
  }).expect(200);
  await write(owner, 'patch', '/api/applications/' + rejected.body.application._id + '/status', {
    status: 'shortlisted',
  }).expect(409);
  const withdrawnJob = await createJob('A Role For Withdrawal Rules');
  const withdrawn = await write(
    candidate,
    'post',
    '/api/applications/' + withdrawnJob._id,
    linkApplication,
  ).expect(201);
  await write(
    second,
    'patch',
    '/api/applications/' + withdrawn.body.application._id + '/withdraw',
  ).expect(403);
  await write(
    candidate,
    'patch',
    '/api/applications/' + withdrawn.body.application._id + '/withdraw',
  ).expect(200);
  await write(owner, 'patch', '/api/applications/' + withdrawn.body.application._id + '/status', {
    status: 'shortlisted',
  }).expect(409);
  assert.deepEqual(
    (await Application.findById(withdrawn.body.application._id)).history.map((entry) => entry.to),
    ['submitted', 'withdrawn'],
  );
});
test('concurrent stage updates retain valid transitions and one history event per commit', async () => {
  const job = await createJob('Concurrent Hiring Decision');
  const response = await write(
    candidate,
    'post',
    '/api/applications/' + job._id,
    linkApplication,
  ).expect(201);
  const id = response.body.application._id;
  const replies = await Promise.all([
    write(owner, 'patch', '/api/applications/' + id + '/status', { status: 'reviewing' }),
    write(manager, 'patch', '/api/applications/' + id + '/status', { status: 'rejected' }),
  ]);
  // If the second request observes the first committed state, reviewing -> rejected is also valid.
  const stored = await Application.findById(id);
  assert.equal(replies.filter((reply) => reply.status === 200).length, stored.history.length - 1);
  assert.ok(replies.every((reply) => [200, 409].includes(reply.status)));
  assert.equal(stored.history.filter((entry) => entry.from === 'submitted').length, 1);
});
test('legacy history imports the known state without inventing old transitions', async () => {
  const job = await createJob('Legacy History Import');
  const legacy = await Application.create({
    job: job._id,
    candidate: secondUser._id,
    recruiter: ownerUser._id,
    ...linkApplication,
    status: 'reviewing',
  });
  const before = await Notification.countDocuments();
  await migrateApplicationHistory();
  const migrated = await Application.findById(legacy._id);
  assert.equal(migrated.history.length, 1);
  assert.equal(migrated.history[0].source, 'legacy');
  assert.equal(migrated.history[0].to, 'reviewing');
  assert.equal(await Notification.countDocuments(), before);
  await migrateApplicationHistory();
  assert.equal((await Application.findById(legacy._id)).history.length, 1);
});
test('applicant search combines name, exact skills, stage and pagination privately', async () => {
  const job = await createJob('Searchable Candidate Applications');
  const a = await write(candidate, 'post', '/api/applications/' + job._id, linkApplication).expect(
    201,
  );
  const b = await write(second, 'post', '/api/applications/' + job._id, linkApplication).expect(
    201,
  );
  await write(third, 'post', '/api/applications/' + job._id, linkApplication).expect(201);
  await write(owner, 'patch', '/api/applications/' + a.body.application._id + '/status', {
    status: 'reviewing',
  }).expect(200);
  await write(owner, 'patch', '/api/applications/' + b.body.application._id + '/status', {
    status: 'shortlisted',
  }).expect(200);
  let result = await manager
    .get('/api/jobs/' + job._id + '/applicants?q=Amina&skills=react&status=reviewing')
    .expect(200);
  assert.equal(result.body.pagination.total, 1);
  assert.equal(result.body.applications[0].candidate.name, candidateUser.name);
  result = await owner
    .get('/api/jobs/' + job._id + '/applicants?skills=React,JavaScript')
    .expect(200);
  assert.equal(result.body.pagination.total, 1);
  result = await owner.get('/api/jobs/' + job._id + '/applicants?skills=React').expect(200);
  assert.equal(result.body.pagination.total, 2);
  result = await owner
    .get('/api/jobs/' + job._id + '/applicants?sort=oldest&limit=1&page=2')
    .expect(200);
  assert.equal(result.body.allTotal, 3);
  assert.equal(result.body.pagination.pages, 3);
  assert.equal(
    (await owner.get('/api/jobs/' + job._id + '/applicants?q=%5B').expect(200)).body.pagination
      .total,
    0,
  );
  await owner.get('/api/jobs/' + job._id + '/applicants?skills=a,b,c,d,e,f').expect(400);
  await outsider.get('/api/jobs/' + job._id + '/applicants?q=Amina').expect(403);
});
test('applications and stage changes create private in-app and queued email notifications', async () => {
  const records = await Notification.find({
    recipient: candidateUser._id,
    eventKey: new RegExp('^application:' + mainApplication._id + ':'),
  });
  assert.equal(records.length, 4);
  const hiring = await Notification.find({
    eventKey: 'application:' + mainApplication._id + ':submitted',
  });
  assert.equal(hiring.length, 2);
  assert.equal(
    hiring.some((item) => String(item.recipient) === String(managerUser._id)),
    true,
  );
  const inbox = await candidate.get('/api/notifications?group=applications').expect(200);
  assert.ok(inbox.body.unread > 0);
  assert.equal(
    inbox.body.notifications.some((item) => String(item._id) === String(records[0]._id)),
    true,
  );
  assert.equal(inbox.body.notifications[0].email, undefined);
  await second
    .patch('/api/notifications/' + records[0]._id + '/read')
    .set('Origin', origin)
    .expect(404);
});
test('mark-read, unread counts and mark-all-read are scoped to the signed-in user', async () => {
  const record = await Notification.findOne({ recipient: candidateUser._id });
  await write(candidate, 'patch', '/api/notifications/' + record._id + '/read').expect(200);
  const secondBefore = (await second.get('/api/notifications/count').expect(200)).body.unread;
  await write(candidate, 'post', '/api/notifications/read-all').expect(200);
  assert.equal((await candidate.get('/api/notifications/count').expect(200)).body.unread, 0);
  assert.equal(
    (await second.get('/api/notifications/count').expect(200)).body.unread,
    secondBefore,
  );
});
test('connection requests and acceptance create one notification for the correct recipient', async () => {
  const result = await write(
    second,
    'post',
    '/api/people/' + candidateUser._id + '/connect',
  ).expect(201);
  await write(
    candidate,
    'patch',
    '/api/people/connections/' + result.body.connection._id + '/accept',
  ).expect(200);
  await write(
    candidate,
    'patch',
    '/api/people/connections/' + result.body.connection._id + '/accept',
  ).expect(409);
  const notifications = await Notification.find({
    eventKey: new RegExp('^connection:' + result.body.connection._id + ':'),
  });
  assert.equal(notifications.length, 2);
  assert.equal(
    String(notifications.find((entry) => entry.eventKey.endsWith('requested')).recipient),
    String(candidateUser._id),
  );
  assert.equal(
    String(notifications.find((entry) => entry.eventKey.endsWith('accepted')).recipient),
    String(secondUser._id),
  );
});
test('email preferences disable delivery while retaining in-app activity', async () => {
  await write(second, 'put', '/api/notifications/preferences', {
    applicationEmails: false,
    connectionEmails: true,
  }).expect(200);
  await notifyUsers([secondUser._id], {
    eventKey: 'test:optout',
    group: 'applications',
    title: 'A private activity',
    message: 'This remains in-app.',
    actionUrl: '/dashboard/applications',
  });
  const notification = await Notification.findOne({
    recipient: secondUser._id,
    eventKey: 'test:optout',
  });
  assert.equal(notification.email.status, 'disabled');
  assert.ok((await second.get('/api/notifications').expect(200)).body.pagination.total > 0);
});
test('durable email worker delivers queued activity and respects late opt-out', async () => {
  await deliverPendingNotifications({ limit: 100 });
  assert.ok(testOutbox.some((mail) => mail.subject.includes('Your application was updated')));
  assert.ok(await Notification.exists({ 'email.status': 'sent', 'email.delivery': 'test' }));
  await write(second, 'put', '/api/notifications/preferences', {
    applicationEmails: true,
    connectionEmails: true,
  }).expect(200);
  await notifyUsers([secondUser._id], {
    eventKey: 'test:late-optout',
    group: 'applications',
    title: 'Late preference check',
    message: 'This should not be emailed.',
    actionUrl: '/dashboard/applications',
  });
  await write(second, 'put', '/api/notifications/preferences', {
    applicationEmails: false,
    connectionEmails: true,
  }).expect(200);
  await deliverPendingNotifications();
  assert.equal(
    (await Notification.findOne({ eventKey: 'test:late-optout' })).email.status,
    'disabled',
  );
  assert.equal(
    testOutbox.some((mail) => mail.subject.includes('Late preference check')),
    false,
  );
});
test('email failures persist a retry and independent workers claim each message once', async () => {
  await notifyUsers([candidateUser._id], {
    eventKey: 'test:retry',
    group: 'applications',
    title: 'Delivery retry test',
    message: 'A controlled retry fixture.',
    actionUrl: '/dashboard/applications',
  });
  await deliverPendingNotifications({
    sender: async () => {
      throw new Error('Controlled transport failure');
    },
  });
  let record = await Notification.findOne({ eventKey: 'test:retry' });
  assert.equal(record.email.status, 'failed');
  assert.equal(record.email.attempts, 1);
  assert.equal(await deliverPendingNotifications(), 0);
  await Notification.updateOne(
    { _id: record._id },
    { $set: { 'email.nextAttemptAt': new Date(Date.now() - 1) } },
  );
  let sends = 0;
  const sender = async () => {
    sends++;
    return { delivery: 'test' };
  };
  await Promise.all([
    deliverPendingNotifications({ limit: 1, sender }),
    deliverPendingNotifications({ limit: 1, sender }),
  ]);
  record = await Notification.findById(record._id);
  assert.equal(sends, 1);
  assert.equal(record.email.status, 'sent');
});
test('removing a manager revokes CV, profile and application-stage access', async () => {
  await write(
    owner,
    'delete',
    '/api/companies/' + company._id + '/members/' + managerUser._id,
  ).expect(200);
  await manager.get('/api/files/' + originalFile.fileId).expect(404);
  await manager.get('/api/applications/' + mainApplication._id + '/candidate-profile').expect(403);
  await write(manager, 'patch', '/api/applications/' + mainApplication._id + '/status', {
    status: 'reviewing',
  }).expect(403);
});
