import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile, rm, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

const temporary = await mkdtemp(join(tmpdir(), 'nexthire-v14-'));
process.env.NODE_ENV = 'test';
process.env.MAIL_MODE = 'test';
process.env.JWT_SECRET = randomBytes(48).toString('hex');
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.APP_URL = 'http://localhost:5173';
process.env.BILLING_MODE = 'demo';
process.env.BACKUP_DIR = temporary;
process.env.BACKUP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
const { app } = await import('../src/app.js');
const { connectDatabase } = await import('../src/config/db.js');
const { features } = await import('../src/config/features.js');
const { User } = await import('../src/models/User.js');
const { Job } = await import('../src/models/Job.js');
const { Company } = await import('../src/models/Company.js');
const { Application } = await import('../src/models/Application.js');
const { JobView } = await import('../src/models/JobView.js');
const { CvDraft, CvReview } = await import('../src/models/CvDraft.js');
const { BillingOrder, BillingEntitlement } = await import('../src/models/Billing.js');
const { BackupRecord, OperationState, ErrorEvent } = await import('../src/models/Operations.js');
const { Notification } = await import('../src/models/Notification.js');
const { SavedSearch } = await import('../src/models/SavedSearch.js');
const { reportRange, csvCell } = await import('../src/lib/analytics.js');
const { cvSchema, buildCvPdf, reviewCv } = await import('../src/lib/cv.js');
const { storeFile, fileBucket } = await import('../src/lib/files.js');
const { newBillingOrder, confirmProviderOrder, fulfilOrder, repairBillingActivations } =
  await import('../src/lib/billing.js');
const {
  moneyPaisa,
  verifyProviderSignature,
  initiateProviderPayment,
  validateProviderPayment,
  queryProviderOrder,
} = await import('../src/lib/sslcommerz.js');
const { acquireWriteLease, withMaintenance } = await import('../src/lib/operation-state.js');
const {
  createEncryptedBackup,
  verifyEncryptedBackup,
  restoreEncryptedBackup,
  backupPath,
  applyBackupRetention,
  backupCollections,
} = await import('../src/lib/backups.js');
const { recordOperationalError } = await import('../src/lib/monitoring.js');
const { issueEmailVerification, verificationHash } =
  await import('../src/lib/email-verification.js');
const { testOutbox } = await import('../src/lib/mail.js');
const { notifyUsers, deliverPendingNotifications } = await import('../src/lib/notifications.js');
const { processSavedSearches } = await import('../src/lib/discovery.js');
const origin = 'http://localhost:5173',
  password = 'TestV14Password123!';
const write = (agent, method, path, body) => agent[method](path).set('Origin', origin).send(body);
const days = (n) => new Date(Date.now() + n * 86400000);
let mongo,
  users,
  agents,
  company,
  otherCompany,
  mainJob,
  annualJob,
  otherJob,
  memberJob,
  draft,
  backup,
  backupSummary,
  subscription;
let newAgent, newUser, verificationToken;
async function job(title, extra = {}) {
  return Job.create({
    title,
    company: company.name,
    companyId: company._id,
    recruiter: users.owner._id,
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
      'Build accessible modern software with Kubernetes observability and a collaborative team.',
    requirements: ['Experience with web applications'],
    responsibilities: ['Build useful software'],
    skills: ['React', 'Node.js'],
    deadline: days(120),
    ...extra,
  });
}
const checkout = (kind, extra = {}) =>
  write(agents.owner, 'post', '/api/billing/checkout', {
    kind,
    companyId: String(company._id),
    clientId: randomUUID(),
    ...extra,
  });
async function pay(kind, extra = {}) {
  const response = await checkout(kind, extra).expect(201);
  return (
    await write(agents.owner, 'post', '/api/billing/orders/' + response.body.order._id + '/demo', {
      outcome: 'success',
    }).expect(200)
  ).body.order;
}
const providerConfig = () => ({
  ...features,
  billingMode: 'sslcommerz_sandbox',
  sslStoreId: 'contract_test_store',
  sslStorePassword: 'fake-contract-password',
  publicApiUrl: 'https://api.example.test',
});
const proofFor = (order, extra = {}) => ({
  status: 'VALID',
  val_id: 'test-' + order._id,
  tran_id: order.transactionId,
  currency: 'BDT',
  amount: (order.amount / 100).toFixed(2),
  currency_type: 'BDT',
  currency_amount: (order.amount / 100).toFixed(2),
  risk_level: '0',
  bank_tran_id: 'contract-bank-reference',
  ...extra,
});
const jsonResponse = (data) =>
  new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
function sign(body, password) {
  const names = Object.keys(body),
    fields = { ...body, store_passwd: createHash('md5').update(password).digest('hex') };
  return {
    ...body,
    verify_key: names.join(','),
    verify_sign: createHash('md5')
      .update(
        Object.keys(fields)
          .sort()
          .map((key) => key + '=' + fields[key])
          .join('&'),
      )
      .digest('hex'),
  };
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
  await connectDatabase(mongo.getUri('nexthire_v14_test'));
  users = {};
  agents = {};
  const passwordHash = await bcrypt.hash(password, 10);
  for (const [key, role] of [
    ['owner', 'recruiter'],
    ['manager', 'recruiter'],
    ['member', 'recruiter'],
    ['outsider', 'recruiter'],
    ['candidate', 'candidate'],
    ['second', 'candidate'],
    ['admin', 'admin'],
  ]) {
    users[key] = await User.create({
      name: 'Test ' + key,
      email: key + '@v14.test',
      role,
      passwordHash,
      ...(key === 'owner'
        ? {
            company: 'Growth Studio',
            emailVerifiedAt: new Date(),
            recruiterVerification: { status: 'verified' },
          }
        : {}),
      ...(role === 'candidate'
        ? {
            skills: ['React', 'Node.js'],
            bio: 'I build accessible web software and document practical projects for collaborative teams.',
          }
        : {}),
    });
    agents[key] = request.agent(app);
    await write(agents[key], 'post', '/api/auth/login', {
      email: users[key].email,
      password,
    }).expect(200);
  }
  company = await Company.create({
    name: 'Growth Studio',
    slug: 'growth-v14',
    owner: users.owner._id,
    members: [
      { user: users.owner._id, role: 'owner' },
      { user: users.manager._id, role: 'manager' },
      { user: users.member._id, role: 'recruiter' },
    ],
  });
  otherCompany = await Company.create({
    name: 'Other Studio',
    slug: 'other-v14',
    owner: users.outsider._id,
    members: [{ user: users.outsider._id, role: 'owner' }],
  });
  mainJob = await job('Growth React Engineer');
  annualJob = await job('Annual React Engineer', {
    salaryPeriod: 'year',
    salaryMin: 500000,
    salaryMax: 900000,
  });
  otherJob = await job('External Python Engineer', {
    company: otherCompany.name,
    companyId: otherCompany._id,
    recruiter: users.outsider._id,
    skills: ['Python'],
    currency: 'USD',
    salaryMin: 1000,
    salaryMax: 2500,
  });
  memberJob = await job('Member JavaScript Engineer', {
    recruiter: users.member._id,
    skills: ['JavaScript'],
  });
  await Application.create({
    job: mainJob._id,
    candidate: users.candidate._id,
    recruiter: users.owner._id,
    coverLetter: 'A practical application with relevant projects.',
    status: 'shortlisted',
    history: [
      { to: 'submitted', source: 'event' },
      { from: 'submitted', to: 'shortlisted', source: 'event' },
    ],
  });
  await Application.create({
    job: mainJob._id,
    candidate: users.second._id,
    recruiter: users.owner._id,
    coverLetter: 'An imported legacy application.',
    status: 'hired',
    history: [{ to: 'hired', source: 'legacy' }],
  });
});
after(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
  await rm(temporary, { recursive: true, force: true });
});

test('salary overlap requires matching currency and salary period', async () => {
  const response = await request(app)
    .get('/api/jobs')
    .query({ currency: 'BDT', salaryMin: 65000, salaryMax: 80000, salaryPeriod: 'month' })
    .expect(200);
  assert(response.body.jobs.some((item) => item._id === String(mainJob._id)));
  assert(
    !response.body.jobs.some((item) =>
      [annualJob, otherJob].some((job) => String(job._id) === item._id),
    ),
  );
});
test('invalid and reversed salary filters are rejected', async () => {
  for (const query of [
    { salaryMin: 1 },
    { currency: 'BDT', salaryMin: 80000, salaryMax: 70000 },
    { currency: 'BDT', salaryMin: 'NaN' },
    { currency: 'BDT', salaryMax: -1 },
  ])
    await request(app).get('/api/jobs').query(query).expect(400);
});
test('all exact skills must match and regex characters are literal', async () => {
  const matches = (
    await request(app).get('/api/jobs').query({ skills: 'react, NODE.JS' }).expect(200)
  ).body.jobs;
  assert(matches.some((item) => item._id === String(mainJob._id)));
  assert(!matches.some((item) => item._id === String(memberJob._id)));
  const literal = (await request(app).get('/api/jobs').query({ skills: 'React.*' }).expect(200))
    .body.jobs;
  assert.equal(literal.length, 0);
  await request(app).get('/api/jobs').query({ skills: 'a,b,c,d,e,f' }).expect(400);
});
test('posting-date filter uses first publication date', async () => {
  const old = await job('Older first publication', { publishedAt: days(-15) });
  const result = (await request(app).get('/api/jobs').query({ postedWithin: '7' }).expect(200))
    .body;
  assert(!result.jobs.some((item) => item._id === String(old._id)));
  assert(result.jobs.some((item) => item._id === String(mainJob._id)));
});
test('indexed search reaches descriptions and preserves private moderation', async () => {
  const hidden = await job('Hidden role', { moderationStatus: 'hidden' });
  const result = (
    await request(app)
      .get('/api/jobs')
      .query({ q: 'Kubernetes', searchMode: 'indexed', sort: 'relevance' })
      .expect(200)
  ).body;
  assert(result.jobs.some((item) => item._id === String(mainJob._id)));
  assert(!result.jobs.some((item) => item._id === String(hidden._id)));
  assert(
    result.jobs.every(
      (item) => item._searchScore === undefined && item._promotionRank === undefined,
    ),
  );
  await request(app).get('/api/jobs').query({ sort: 'relevance', q: 'React' }).expect(400);
});
test('text and salary indexes exist on the real MongoDB collection', async () => {
  const indexes = await Job.collection.indexes();
  assert(indexes.some((index) => index.name === 'job_search_text' && index.weights.title === 8));
  assert(indexes.some((index) => index.key.salaryPeriod === 1 && index.key.salaryMax === 1));
});
test('advanced filters survive saved-search edits and match new job alerts', async () => {
  const response = await write(agents.candidate, 'post', '/api/discovery/saved-searches', {
    name: 'Advanced React alerts',
    enabled: true,
    criteria: {
      q: 'React',
      searchMode: 'indexed',
      skills: 'Node.js',
      currency: 'BDT',
      salaryMin: 60000,
      postedWithin: '7',
    },
  }).expect(201);
  const saved = response.body.search;
  assert.equal(saved.criteria.salaryMin, 60000);
  const next = await job('React new alert match');
  await SavedSearch.updateOne(
    { _id: saved._id },
    {
      $set: { cursorAt: new Date(Date.now() - 5000), lastCheckedAt: null, leaseUntil: new Date(0) },
      $unset: { cursorId: 1 },
    },
  );
  await processSavedSearches();
  assert(
    await Notification.exists({
      recipient: users.candidate._id,
      'context.savedSearch': saved._id,
      'context.job': next._id,
    }),
  );
});
test('ordinary search retains its existing substring behavior', async () => {
  const result = (await request(app).get('/api/jobs').query({ q: 'owth Re' }).expect(200)).body;
  assert(result.jobs.some((item) => item._id === String(mainJob._id)));
});

test('job views deduplicate an anonymous visitor per job and UTC day', async () => {
  await request(app)
    .get('/api/jobs/' + mainJob._id)
    .expect(200);
  await request(app)
    .get('/api/jobs/' + mainJob._id)
    .expect(200);
  assert.equal(await JobView.countDocuments({ job: mainJob._id }), 1);
  const entry = await JobView.findOne({ job: mainJob._id }).lean();
  assert.equal(entry.visitorHash.length, 64);
  assert.equal(entry.ip, undefined);
  assert.equal(entry.expiresAt - entry.day, 90 * 86400000);
});
test('job owners and administrators do not inflate reach counts', async () => {
  const count = await JobView.countDocuments({ job: mainJob._id });
  await agents.owner.get('/api/jobs/' + mainJob._id).expect(200);
  await agents.admin.get('/api/jobs/' + mainJob._id).expect(200);
  assert.equal(await JobView.countDocuments({ job: mainJob._id }), count);
});
test('reports use the company review scope and exclude other companies', async () => {
  const owner = (await agents.owner.get('/api/analytics').expect(200)).body;
  const manager = (await agents.manager.get('/api/analytics').expect(200)).body;
  assert(owner.jobs.some((item) => item._id === String(mainJob._id)));
  assert(!owner.jobs.some((item) => item._id === String(otherJob._id)));
  assert.equal(manager.summary.jobs, owner.summary.jobs);
  assert.equal(owner.summary.applications, 2);
  assert.equal(owner.stages.hired, 1);
  assert.equal(owner.transitions.shortlisted, 1);
  assert.equal(owner.transitions.hired, undefined);
});
test('recruiter members see their own jobs only; reports require a hiring role', async () => {
  const report = (await agents.member.get('/api/analytics').expect(200)).body;
  assert.equal(report.jobs.length, 1);
  assert.equal(report.jobs[0]._id, String(memberJob._id));
  await agents.candidate.get('/api/analytics').expect(403);
  await request(app).get('/api/analytics').expect(401);
  await agents.owner
    .get('/api/analytics')
    .query({ company: String(otherCompany._id) })
    .expect(403);
});
test('date range validation handles future, invalid, reversed and excessive ranges', () => {
  for (const query of [
    { from: '2026-02-30' },
    { from: '2027-01-02', to: '2027-01-01' },
    { from: '2020-01-01', to: '2022-01-01' },
    { to: '2999-01-01' },
  ])
    assert.throws(() => reportRange(query));
  assert.equal(
    reportRange({ from: '2026-01-01', to: '2026-01-01' }, new Date('2026-01-02')).end.toISOString(),
    '2026-01-02T00:00:00.000Z',
  );
});
test('CSV export is permission scoped and neutralizes spreadsheet formulas', async () => {
  assert.equal(csvCell(' =HYPERLINK("bad")'), '"\' =HYPERLINK(""bad"")"');
  const result = await agents.owner.get('/api/analytics/export').expect(200);
  assert.match(result.headers['content-type'], /text\/csv/);
  assert(result.text.includes(mainJob.title));
  assert(!result.text.includes(otherJob.title));
});

test('CV draft starts from the candidate profile and remains private', async () => {
  const result = (await agents.candidate.get('/api/cv/draft').expect(200)).body;
  assert.equal(result.saved, false);
  assert.equal(result.draft.__v, -1);
  draft = cvSchema.parse({
    ...result.draft.data,
    name: 'আমিনা রহমান',
    summary: 'আমি React এবং Node.js ব্যবহার করে web software তৈরি করি।',
    career: {
      projects: [
        {
          title: 'NextHire demo',
          description: 'Built 3 accessible project pages with a clear application flow.',
          technologies: ['React'],
          url: 'https://example.com/project',
        },
      ],
    },
  });
  await agents.owner.get('/api/cv/draft').expect(403);
  await request(app).get('/api/cv/draft/pdf').expect(401);
});
test('CV save is version checked and cannot update the public profile', async () => {
  await write(agents.candidate, 'put', '/api/cv/draft', { revision: -1, data: draft }).expect(200);
  await write(agents.candidate, 'put', '/api/cv/draft', { revision: -1, data: draft }).expect(409);
  await write(agents.candidate, 'put', '/api/cv/draft', { revision: 8, data: draft }).expect(409);
  assert.equal((await User.findById(users.candidate._id)).name, users.candidate.name);
  assert.equal((await agents.second.get('/api/cv/draft').expect(200)).body.saved, false);
});
test('CV PDF contains real embedded Bengali fonts and a valid PDF document', async () => {
  const response = await agents.candidate
    .get('/api/cv/draft/pdf')
    .buffer(true)
    .parse((res, done) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    })
    .expect(200);
  assert.equal(response.body.subarray(0, 5).toString(), '%PDF-');
  assert(response.body.length > 5000);
  assert.equal(
    response.body.toString('latin1').match(/\/Type \/Page\b/g).length,
    1,
    'A concise CV must not add an empty page for the footer.',
  );
  assert.match(response.headers['content-disposition'], /attachment/);
  assert(response.body.toString('latin1').includes('/FontFile2'));
});
test('long CV exports paginate and reject invalid career dates before saving', async () => {
  const long = cvSchema.parse({
    ...draft,
    summary: 'A practical software project with documented outcomes. '.repeat(40),
    career: {
      experience: Array.from({ length: 12 }, (_, i) => ({
        company: 'Example Team ' + i,
        title: 'Student developer',
        description: 'Documented and tested accessible software workflows. '.repeat(15),
        startDate: '2024-01',
        endDate: '2025-01',
      })),
    },
  });
  const pdf = await buildCvPdf(long);
  assert(pdf.toString('latin1').match(/\/Type \/Page\b/g).length > 1);
  await write(agents.candidate, 'put', '/api/cv/draft', {
    revision: 0,
    data: {
      ...draft,
      career: {
        experience: [
          { company: 'Test Co', title: 'Developer', startDate: '2025-02', endDate: '2024-01' },
        ],
      },
    },
  }).expect(400);
});
test('using a generated CV stores a private GridFS PDF and preserves submitted CV snapshots', async () => {
  const old = await storeFile(
    Buffer.from('%PDF-1.7\nold application snapshot'),
    'old.pdf',
    'application/pdf',
    users.candidate._id,
    'resume',
  );
  await Application.updateOne(
    { job: mainJob._id, candidate: users.candidate._id },
    { $set: { resumeFile: old } },
  );
  const result = (
    await write(agents.candidate, 'post', '/api/cv/draft/use', { revision: 0 }).expect(200)
  ).body;
  assert.notEqual(result.file.fileId, String(old.fileId));
  assert.equal(
    String(
      (await Application.findOne({ job: mainJob._id, candidate: users.candidate._id })).resumeFile
        .fileId,
    ),
    String(old.fileId),
  );
  await agents.outsider.get('/api/files/' + result.file.fileId).expect(404);
});
test('basic feedback is explicitly labelled and scoped to the saved revision', async () => {
  const result = (
    await write(agents.candidate, 'post', '/api/cv/reviews', {
      revision: 0,
      useAI: false,
      jobDescription: 'React developer role',
    }).expect(201)
  ).body.review;
  assert.equal(result.mode, 'basic');
  assert.match(result.report.overview, /not AI-generated/);
  await write(agents.candidate, 'post', '/api/cv/reviews', { revision: 2, useAI: false }).expect(
    409,
  );
  assert.equal((await agents.second.get('/api/cv/reviews').expect(200)).body.reviews.length, 0);
  await write(agents.second, 'delete', '/api/cv/reviews/' + result._id).expect(404);
});
test('Ollama receives only writing content and must return schema-valid JSON', async () => {
  let payload;
  const report = {
    overview: 'Clear project evidence.',
    strengths: ['A working project is described.'],
    improvements: [],
    questions: [],
    suggestedSummary: '',
  };
  const result = await reviewCv(draft, {
    useAI: true,
    language: 'bn',
    config: features,
    fetcher: async (url, options) => {
      assert.equal(url, features.ollamaUrl + '/api/chat');
      payload = JSON.parse(options.body);
      return jsonResponse({ message: { content: JSON.stringify(report) } });
    },
  });
  assert.equal(result.mode, 'ollama');
  assert.equal(payload.stream, false);
  assert.equal(payload.format.type, 'object');
  const content = JSON.parse(payload.messages[1].content);
  for (const key of ['name', 'email', 'phone', 'website', 'location'])
    assert.equal(content[key], undefined);
  assert.equal(content.language, 'Bangla');
  assert.equal(content.skills[0], 'React');
});
test('unavailable, oversized or malformed Ollama responses fall back honestly', async () => {
  for (const fetcher of [
    async () => {
      throw new Error('offline');
    },
    async () => jsonResponse({ message: { content: 'not json' } }),
    async () => new Response('x'.repeat(100001)),
  ]) {
    const result = await reviewCv(draft, { useAI: true, fetcher });
    assert.equal(result.mode, 'basic');
    assert.match(result.fallbackReason, /could not complete/);
  }
});
test('disabling AI makes no model request and keeps the basic review available', async () => {
  const result = await reviewCv(draft, {
    useAI: true,
    config: { ...features, ollamaEnabled: false },
    fetcher: () => {
      throw new Error('must never run');
    },
  });
  assert.equal(result.mode, 'basic');
  assert.match(result.fallbackReason, /disabled/);
});

test('billing catalogue uses server prices and clearly reports no automatic renewal', async () => {
  const result = (await agents.owner.get('/api/billing/catalog').expect(200)).body;
  assert.equal(result.mode, 'demo');
  assert.equal(result.promotion.price, 49900);
  assert.equal(result.subscription.credits, 3);
  assert.equal(result.automaticRenewal, false);
  await agents.candidate.get('/api/billing/catalog').expect(403);
});
test('company owners and managers can bill; members and outsiders cannot', async () => {
  await agents.owner.get('/api/billing/company/' + company._id).expect(200);
  await agents.manager.get('/api/billing/company/' + company._id).expect(200);
  await agents.member.get('/api/billing/company/' + company._id).expect(403);
  await agents.outsider.get('/api/billing/company/' + company._id).expect(403);
});
test('checkout rejects client prices, foreign jobs and closed jobs', async () => {
  await checkout('promotion', { jobId: String(mainJob._id), amount: 1 }).expect(400);
  await checkout('promotion', { jobId: String(otherJob._id) }).expect(404);
  const closed = await job('Closed promo target', { status: 'closed' });
  await checkout('promotion', { jobId: String(closed._id) }).expect(409);
  const short = await job('Short deadline', { deadline: days(2) });
  await checkout('promotion', { jobId: String(short._id) }).expect(409);
});
test('checkout reference retries return the same immutable order', async () => {
  const body = { jobId: String(mainJob._id), clientId: randomUUID() };
  const first = (await checkout('promotion', body).expect(201)).body.order;
  const second = (await checkout('promotion', body).expect(200)).body.order;
  assert.equal(first._id, second._id);
  assert.equal(first.amount, 49900);
  await checkout('subscription', { clientId: body.clientId }).expect(409);
  assert.equal(first.transactionId.length, 28);
});
test('demo payment activation and duplicate callbacks do not duplicate benefits', async () => {
  const pending = (await checkout('promotion', { jobId: String(mainJob._id) }).expect(201)).body
    .order;
  const path = '/api/billing/orders/' + pending._id + '/demo';
  const first = (await write(agents.owner, 'post', path, { outcome: 'success' }).expect(200)).body
    .order;
  const promoted = (await Job.findById(mainJob._id)).promotedUntil;
  await write(agents.owner, 'post', path, { outcome: 'success' }).expect(200);
  await write(agents.owner, 'post', path, { outcome: 'failed' }).expect(200);
  assert.equal((await Job.findById(mainJob._id)).promotedUntil.getTime(), promoted.getTime());
  assert.equal(await BillingEntitlement.countDocuments({ order: first._id }), 1);
  assert.equal((await BillingOrder.findById(first._id)).status, 'paid');
  assert(first.fulfilledAt);
});
test('sponsored placement is labelled data and only ranks newest sorting', async () => {
  const newest = (await request(app).get('/api/jobs').expect(200)).body.jobs;
  assert.equal(newest[0]._id, String(mainJob._id));
  assert(newest[0].promotedUntil);
  const annual = (
    await request(app)
      .get('/api/jobs')
      .query({ currency: 'BDT', salaryPeriod: 'year', sort: 'salary' })
      .expect(200)
  ).body.jobs;
  assert.equal(annual[0]._id, String(annualJob._id));
});
test('subscription purchase grants a dated pass and additive promotion credits', async () => {
  const order = await pay('subscription');
  subscription = await BillingEntitlement.findOne({ order: order._id });
  assert.equal(subscription.creditsTotal, 3);
  assert.equal(subscription.endsAt - subscription.startsAt, 30 * 86400000);
  assert.equal(subscription.redemptions.length, 0);
  assert.equal((await Job.findById(otherJob._id)).promotedUntil, undefined);
});
test('credit redemption is company scoped and idempotent per activation reference', async () => {
  const data = {
    companyId: String(company._id),
    grantId: String(subscription._id),
    jobId: String(memberJob._id),
    clientId: randomUUID(),
  };
  const one = (await write(agents.manager, 'post', '/api/billing/redeem', data).expect(200)).body
    .redemption;
  const two = (await write(agents.manager, 'post', '/api/billing/redeem', data).expect(200)).body
    .redemption;
  assert.equal(one.endAt, two.endAt);
  assert.equal((await BillingEntitlement.findById(subscription._id)).redemptions.length, 1);
  await write(agents.owner, 'post', '/api/billing/redeem', {
    ...data,
    jobId: String(mainJob._id),
  }).expect(409);
  await write(agents.outsider, 'post', '/api/billing/redeem', {
    ...data,
    clientId: randomUUID(),
  }).expect(403);
});
test('credit balance cannot overspend under simultaneous requests', async () => {
  const body = {
    companyId: String(company._id),
    grantId: String(subscription._id),
    jobId: String(annualJob._id),
  };
  const results = await Promise.all(
    Array.from({ length: 5 }, () =>
      write(agents.owner, 'post', '/api/billing/redeem', { ...body, clientId: randomUUID() }),
    ),
  );
  assert(results.every((result) => [200, 409].includes(result.status)));
  let grant = await BillingEntitlement.findById(subscription._id);
  while (grant.redemptions.length < 3) {
    await write(agents.owner, 'post', '/api/billing/redeem', {
      ...body,
      clientId: randomUUID(),
    }).expect(200);
    grant = await BillingEntitlement.findById(subscription._id);
  }
  await write(agents.owner, 'post', '/api/billing/redeem', {
    ...body,
    clientId: randomUUID(),
  }).expect(409);
  assert.equal(grant.redemptions.length, 3);
});
test('manual renewal queues the next pass after the existing pass ends', async () => {
  const order = await pay('subscription');
  const renewed = await BillingEntitlement.findOne({ order: order._id });
  assert.equal(renewed.startsAt.getTime(), subscription.endsAt.getTime());
  await write(agents.owner, 'post', '/api/billing/redeem', {
    companyId: String(company._id),
    grantId: String(renewed._id),
    jobId: String(mainJob._id),
    clientId: randomUUID(),
  }).expect(409);
});
test('activation repair recovers a credit saved before its job projection', async () => {
  const grant = await BillingEntitlement.findById(subscription._id),
    redemption = grant.redemptions[0];
  await Job.updateOne({ _id: redemption.job }, { $unset: { promotedUntil: 1 } });
  await repairBillingActivations();
  assert((await Job.findById(redemption.job)).promotedUntil >= redemption.endAt);
});
test('real SSLCOMMERZ checkout requires verified email and never trusts client prices', async () => {
  await assert.rejects(
    () =>
      newBillingOrder(
        users.manager,
        { companyId: String(company._id), kind: 'subscription', clientId: randomUUID() },
        providerConfig(),
      ),
    /Verify your account email/,
  );
});
test('SSLCOMMERZ initiation follows the digital-services form contract', async () => {
  const { order } = await newBillingOrder(
    users.owner,
    { companyId: String(company._id), kind: 'subscription', clientId: randomUUID() },
    providerConfig(),
  );
  const result = await initiateProviderPayment(
    order,
    {
      name: 'Test owner',
      email: users.owner.email,
      phone: '01700000000',
      address: '10 Example Road',
      city: 'Dhaka',
      postcode: '1200',
      country: 'Bangladesh',
    },
    {
      config: providerConfig(),
      fetcher: async (url, options) => {
        assert.equal(url, 'https://sandbox.sslcommerz.com/gwprocess/v4/api.php');
        assert.equal(options.redirect, 'error');
        const body = new URLSearchParams(options.body);
        assert.equal(body.get('total_amount'), '999.00');
        assert.equal(body.get('shipping_method'), 'NO');
        assert.equal(body.get('product_profile'), 'non-physical-goods');
        assert.match(body.get('ipn_url'), /^https:\/\/api.example.test\//);
        return jsonResponse({
          status: 'SUCCESS',
          sessionkey: 'fake-session',
          GatewayPageURL: 'https://sandbox.sslcommerz.com/test-checkout',
        });
      },
    },
  );
  assert.equal(result.sessionKey, 'fake-session');
});
test('provider money parsing uses exact paisa; signature detects tampering', () => {
  assert.equal(moneyPaisa('499.01'), 49901);
  assert.throws(() => moneyPaisa('499.001'));
  assert.throws(() => moneyPaisa('-1'));
  assert.throws(() => moneyPaisa('1e3'));
  const signed = sign({ tran_id: 'test123', status: 'VALID', amount: '499.00' }, 'fake');
  assert(verifyProviderSignature(signed, 'fake'));
  assert(!verifyProviderSignature({ ...signed, amount: '1.00' }, 'fake'));
  assert(!verifyProviderSignature({ ...signed, verify_key: 'status,status' }, 'fake'));
});
test('server validation rejects wrong transaction, currency, amount, status and risk decision', async () => {
  const { order } = await newBillingOrder(
    users.owner,
    { companyId: String(company._id), kind: 'subscription', clientId: randomUUID() },
    providerConfig(),
  );
  for (const extra of [
    { tran_id: 'wrong' },
    { currency: 'USD' },
    { amount: '998.99' },
    { currency_amount: '998.99' },
    { status: 'FAILED' },
    { risk_level: 'unknown' },
  ]) {
    await assert.rejects(() =>
      validateProviderPayment(order, 'validation', {
        config: providerConfig(),
        fetcher: async () => jsonResponse(proofFor(order, extra)),
      }),
    );
  }
  assert.equal((await BillingOrder.findById(order._id)).status, 'pending');
  assert.equal(await BillingEntitlement.countDocuments({ order: order._id }), 0);
});
test('risky provider-confirmed payments stay inactive until an admin review', async () => {
  const { order } = await newBillingOrder(
    users.owner,
    { companyId: String(company._id), kind: 'subscription', clientId: randomUUID() },
    providerConfig(),
  );
  const held = await confirmProviderOrder(order, 'validation-risk', {
    config: providerConfig(),
    fetcher: async () => jsonResponse(proofFor(order, { risk_level: '1' })),
  });
  assert.equal(held.status, 'paid');
  assert(held.reviewRequired);
  assert.equal(await BillingEntitlement.countDocuments({ order: order._id }), 0);
  await write(agents.owner, 'patch', '/api/billing/admin/orders/' + order._id + '/review', {
    note: 'Merchant confirmation complete.',
  }).expect(403);
  const approved = await write(
    agents.admin,
    'patch',
    '/api/billing/admin/orders/' + order._id + '/review',
    { note: 'Merchant confirmation and risk review complete.' },
  ).expect(200);
  assert(approved.body.order.fulfilledAt);
});
test('transaction query filters unrelated results and revalidation remains necessary', async () => {
  const { order } = await newBillingOrder(
    users.owner,
    { companyId: String(company._id), kind: 'subscription', clientId: randomUUID() },
    providerConfig(),
  );
  const result = await queryProviderOrder(order, {
    config: providerConfig(),
    fetcher: async () =>
      jsonResponse({
        APIConnect: 'DONE',
        element: [
          { tran_id: 'unrelated', status: 'VALID', val_id: 'wrong' },
          { tran_id: order.transactionId, status: 'VALID', val_id: 'right' },
        ],
      }),
  });
  assert.deepEqual(result, { status: 'success', validationId: 'right' });
  assert.equal((await BillingOrder.findById(order._id)).status, 'pending');
});
test('browser return alone cannot activate a provider order; forged IPN is rejected', async () => {
  const { order } = await newBillingOrder(
    users.owner,
    { companyId: String(company._id), kind: 'subscription', clientId: randomUUID() },
    providerConfig(),
  );
  await request(app)
    .get('/api/billing/provider/success')
    .query({ tran_id: order.transactionId })
    .expect(303);
  await request(app)
    .post('/api/billing/provider/ipn')
    .type('form')
    .send({
      tran_id: order.transactionId,
      status: 'VALID',
      val_id: 'fake',
      verify_key: 'status',
      verify_sign: '0'.repeat(32),
    })
    .expect(400);
  assert.equal((await BillingOrder.findById(order._id)).status, 'pending');
});
test('signed IPN activates only after authoritative validation and remains idempotent', async () => {
  const { order } = await newBillingOrder(
    users.owner,
    { companyId: String(company._id), kind: 'subscription', clientId: randomUUID() },
    providerConfig(),
  );
  const originalFetch = globalThis.fetch,
    originalId = features.sslStoreId,
    originalSecret = features.sslStorePassword;
  features.sslStoreId = providerConfig().sslStoreId;
  features.sslStorePassword = providerConfig().sslStorePassword;
  globalThis.fetch = async () => jsonResponse(proofFor(order));
  try {
    const body = sign(
      {
        tran_id: order.transactionId,
        status: 'VALID',
        val_id: 'test-' + order._id,
        amount: '999.00',
      },
      features.sslStorePassword,
    );
    await request(app).post('/api/billing/provider/ipn').type('form').send(body).expect(200);
    await request(app).post('/api/billing/provider/ipn').type('form').send(body).expect(200);
    assert.equal(await BillingEntitlement.countDocuments({ order: order._id }), 1);
    assert((await BillingOrder.findById(order._id)).fulfilledAt);
  } finally {
    globalThis.fetch = originalFetch;
    features.sslStoreId = originalId;
    features.sslStorePassword = originalSecret;
  }
});

test('operations dashboard requires admin and an additional short-lived password confirmation', async () => {
  await agents.owner.get('/api/operations/status').expect(403);
  assert.equal(
    (await agents.admin.get('/api/operations/status').expect(200)).body.backupUnlocked,
    false,
  );
  await write(agents.admin, 'put', '/api/operations/settings', {
    backupIntervalHours: 24,
    retention: 7,
  }).expect(403);
  await write(agents.admin, 'post', '/api/operations/reauth', {
    password: 'wrong-password',
  }).expect(403);
  const result = await write(agents.admin, 'post', '/api/operations/reauth', { password }).expect(
    200,
  );
  assert(
    result.headers['set-cookie'].some((value) => /nh_ops=.*HttpOnly.*SameSite=Strict/.test(value)),
  );
  assert.equal(
    (await agents.admin.get('/api/operations/status').expect(200)).body.backupUnlocked,
    true,
  );
});
test('backup schedule is opt-in with bounded interval and retention', async () => {
  await write(agents.admin, 'put', '/api/operations/settings', {
    backupIntervalHours: 0,
    retention: 3,
  }).expect(200);
  await write(agents.admin, 'put', '/api/operations/settings', {
    backupIntervalHours: 1,
    retention: 3,
  }).expect(400);
  await write(agents.admin, 'put', '/api/operations/settings', {
    backupIntervalHours: 24,
    retention: 1,
  }).expect(400);
});
test('maintenance drains active writers and blocks new writes until completion', async () => {
  const release = await acquireWriteLease();
  let entered = false;
  const maintenance = withMaintenance(async () => {
    entered = true;
    const result = await write(agents.candidate, 'post', '/api/auth/logout').expect(503);
    assert.equal(result.headers['retry-after'], '2');
    await request(app).get('/api/health').expect(200);
  });
  for (let i = 0; i < 50; i++) {
    const state = await OperationState.findById('global');
    if (state.mode === 'backup') break;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.equal(entered, false);
  await assert.rejects(acquireWriteLease, /maintenance/);
  await release();
  await maintenance;
  assert(entered);
  const nextRelease = await acquireWriteLease();
  await nextRelease();
});
test('backup encrypts application documents and includes all private GridFS data', async () => {
  backup = await createEncryptedBackup({ actor: users.admin._id });
  const file = await readFile(backupPath(backup));
  assert(file.subarray(0, 18).toString().startsWith('NEXTHIRE_BACKUP_V1'));
  assert(!file.includes(Buffer.from(users.owner.email)));
  assert.equal((await stat(backupPath(backup))).mode & 0o777, 0o600);
  backupSummary = await verifyEncryptedBackup(backupPath(backup));
  assert(backupSummary.counts.users >= 7);
  assert(backupSummary.counts['privateUploads.chunks'] >= 2);
  assert(!backupSummary.collections.includes('operationstates'));
  assert(!backupSummary.collections.includes('billinglocks'));
});
test('backup API downloads only encrypted bytes and verifies without changing the source', async () => {
  const response = await agents.admin
    .get('/api/operations/backups/' + backup._id + '/download')
    .expect(200);
  assert.match(response.headers['content-disposition'], /nhbackup/);
  const before = await User.countDocuments();
  await write(agents.admin, 'post', '/api/operations/backups/' + backup._id + '/verify').expect(
    200,
  );
  assert.equal(await User.countDocuments(), before);
  await agents.owner.get('/api/operations/backups/' + backup._id + '/download').expect(403);
});
test('wrong keys and ciphertext tampering fail authentication before restore writes', async () => {
  await assert.rejects(() =>
    verifyEncryptedBackup(backupPath(backup), {
      config: { ...features, backupKey: randomBytes(32).toString('base64') },
    }),
  );
  const data = await readFile(backupPath(backup));
  data[data.length - 24] ^= 1;
  const path = join(temporary, 'tampered.nhbackup');
  await writeFile(path, data, { mode: 0o600 });
  await assert.rejects(() => restoreEncryptedBackup(path, { targetDatabase: 'tamper_target' }));
  assert.equal(
    (await mongoose.connection.getClient().db('tamper_target').listCollections().toArray()).length,
    0,
  );
});
test('restore rejects active, source, reserved and non-empty target databases', async () => {
  for (const targetDatabase of ['nexthire_v14_test', 'admin', 'local', 'config', '../invalid'])
    await assert.rejects(() => restoreEncryptedBackup(backupPath(backup), { targetDatabase }));
  const occupied = mongoose.connection.getClient().db('occupied_target');
  await occupied.collection('existing').insertOne({ safe: true });
  await assert.rejects(
    () => restoreEncryptedBackup(backupPath(backup), { targetDatabase: 'occupied_target' }),
    /not empty/,
  );
  assert.equal(await occupied.collection('existing').countDocuments(), 1);
});
test('real restore preserves BSON, GridFS bytes, unique/text/TTL indexes and source data', async () => {
  const before = await User.countDocuments();
  const result = await restoreEncryptedBackup(backupPath(backup), {
    targetDatabase: 'recovery_v14_test',
  });
  const restored = mongoose.connection.getClient().db(result.database);
  assert.equal(await restored.collection('users').countDocuments(), backupSummary.counts.users);
  const person = await restored.collection('users').findOne({ _id: users.candidate._id });
  assert(person.createdAt instanceof Date);
  assert(person._id instanceof mongoose.Types.ObjectId);
  const originalFiles = await mongoose.connection.db
    .collection('privateUploads.chunks')
    .find()
    .toArray();
  for (const chunk of originalFiles) {
    const copy = await restored.collection('privateUploads.chunks').findOne({ _id: chunk._id });
    assert(copy.data.buffer.equals(chunk.data.buffer));
  }
  const indexes = await restored.collection('jobs').indexes();
  assert(indexes.some((index) => index.name === 'job_search_text'));
  assert(
    (await restored.collection('jobviews').indexes()).some(
      (index) => index.expireAfterSeconds === 0,
    ),
  );
  assert.equal(await User.countDocuments(), before);
  assert(result.sourceUnchanged);
  assert(result.total > 0);
});
test('retention deletes only completed archives beyond the chosen count', async () => {
  const second = await createEncryptedBackup(),
    third = await createEncryptedBackup();
  await applyBackupRetention(2);
  assert.equal(await BackupRecord.countDocuments({ status: 'ready' }), 2);
  assert(await BackupRecord.exists({ _id: third._id }));
  assert(await BackupRecord.exists({ _id: second._id }));
  await assert.rejects(() => stat(backupPath(backup)));
  assert(
    !(await readdir(temporary)).some(
      (name) => name.endsWith('.partial') || name.endsWith('.private'),
    ),
  );
});
test('operational errors group safely, reopen on recurrence and require admin review', async () => {
  await recordOperationalError({
    code: 'CONTRACT_TEST_ERROR',
    source: '/api/test/:id',
    method: 'POST',
    requestId: 'test-reference',
  });
  await recordOperationalError({
    code: 'CONTRACT_TEST_ERROR',
    source: '/api/test/:id',
    method: 'POST',
    requestId: 'test-reference-2',
  });
  const event = await ErrorEvent.findOne({ code: 'CONTRACT_TEST_ERROR' }).lean();
  assert.equal(event.count, 2);
  assert.equal(event.body, undefined);
  assert.equal(event.stack, undefined);
  await write(agents.admin, 'patch', '/api/operations/errors/' + event._id, {
    note: 'Investigated the contract test.',
  }).expect(200);
  await recordOperationalError({
    code: 'CONTRACT_TEST_ERROR',
    source: '/api/test/:id',
    method: 'POST',
  });
  assert.equal((await ErrorEvent.findById(event._id)).resolvedAt, null);
  await agents.candidate.get('/api/operations/errors').expect(403);
});

test('new registration requests verification and exposes neither raw token nor hash', async () => {
  newAgent = request.agent(app);
  const response = await write(newAgent, 'post', '/api/auth/register', {
    name: 'New verified candidate',
    email: 'new@v14.test',
    password,
    role: 'candidate',
  }).expect(201);
  newUser = response.body.user;
  assert.equal(newUser.emailVerifiedAt, null);
  assert.equal(newUser.emailVerificationVersion, 1);
  const mail = testOutbox.findLast((item) => item.to === 'new@v14.test');
  verificationToken = new URL(mail.text.match(/http[^\s]+/)[0]).hash.split('token=')[1];
  assert.equal(verificationToken.length, 64);
  assert(!JSON.stringify(response.body).includes(verificationToken));
  assert.equal(newUser.emailVerificationHash, undefined);
  const stored = await User.findById(newUser._id).select('+emailVerificationHash');
  assert.equal(stored.emailVerificationHash, verificationHash(verificationToken));
  assert.notEqual(stored.emailVerificationHash, verificationToken);
});
test('resend cooldown and activity-mail gate preserve in-app notifications', async () => {
  await write(newAgent, 'post', '/api/auth/email-verification/resend').expect(429);
  await notifyUsers([newUser._id], {
    eventKey: 'v14-before-verification',
    group: 'jobs',
    title: 'A matching role',
    message: 'An in-app notification remains available.',
    actionUrl: '/jobs',
  });
  const notification = await Notification.findOne({
    recipient: newUser._id,
    eventKey: 'v14-before-verification',
  });
  assert.equal(notification.email.status, 'disabled');
  assert.equal(
    (await newAgent.get('/api/auth/email-verification').expect(200)).body.verified,
    false,
  );
});
test('resending replaces the old link and expired links cannot verify', async () => {
  await User.updateOne({ _id: newUser._id }, { $set: { emailVerificationRequestedAt: days(-1) } });
  await write(newAgent, 'post', '/api/auth/email-verification/resend').expect(200);
  const mail = testOutbox.findLast((item) => item.to === 'new@v14.test');
  const replacement = new URL(mail.text.match(/http[^\s]+/)[0]).hash.split('token=')[1];
  await write(request(app), 'post', '/api/auth/email-verification/confirm', {
    token: verificationToken,
  }).expect(400);
  verificationToken = replacement;
  await User.updateOne({ _id: newUser._id }, { $set: { emailVerificationExpiresAt: days(-1) } });
  await write(request(app), 'post', '/api/auth/email-verification/confirm', {
    token: verificationToken,
  }).expect(400);
  await User.updateOne({ _id: newUser._id }, { $set: { emailVerificationExpiresAt: days(1) } });
});
test('verification consumes a token atomically and never signs in the browser', async () => {
  const results = await Promise.all(
    Array.from({ length: 2 }, () =>
      write(request(app), 'post', '/api/auth/email-verification/confirm', {
        token: verificationToken,
      }),
    ),
  );
  assert.deepEqual(results.map((item) => item.status).sort(), [200, 400]);
  assert(results.every((item) => !item.headers['set-cookie']));
  const current = (await newAgent.get('/api/auth/me').expect(200)).body.user;
  assert(current.emailVerifiedAt);
  assert.equal(current.role, 'candidate');
  const stored = await User.findById(newUser._id).select('+emailVerificationHash');
  assert.equal(stored.emailVerificationHash, undefined);
});
test('verified users receive future activity email and legacy accounts retain delivery', async () => {
  await notifyUsers([newUser._id, users.second._id], {
    eventKey: 'v14-after-verification',
    group: 'jobs',
    title: 'A new matching role',
    message: 'Review the role in your account.',
    actionUrl: '/jobs',
  });
  const items = await Notification.find({ eventKey: 'v14-after-verification' });
  assert.equal(items.length, 2);
  assert(items.every((item) => item.email.status === 'pending'));
  const sent = [];
  await deliverPendingNotifications({ limit: 100, sender: async (message) => sent.push(message) });
  assert(sent.some((item) => item.to === 'new@v14.test'));
});
test('verification sender failure clears the matching token and permits retry', async () => {
  await assert.rejects(() =>
    issueEmailVerification(users.second, {
      sender: async () => {
        throw new Error('test mail offline');
      },
    }),
  );
  const user = await User.findById(users.second._id).select(
    '+emailVerificationHash +emailVerificationRequestedAt',
  );
  assert.equal(user.emailVerificationHash, undefined);
  assert.equal(user.emailVerificationRequestedAt, undefined);
});
test('verification fields cannot be forged through profile edits', async () => {
  const response = await write(agents.second, 'put', '/api/auth/profile', {
    name: users.second.name,
    headline: '',
    location: '',
    bio: '',
    company: '',
    website: '',
    resumeUrl: '',
    skills: [],
    discoverable: false,
    emailVerifiedAt: new Date().toISOString(),
    emailVerificationVersion: 1,
  });
  assert.equal(response.status, 200);
  assert.equal((await User.findById(users.second._id)).emailVerifiedAt, null);
});

test('unexpected server errors record route patterns and never raw secrets', async () => {
  const { errorHandler } = await import('../src/middleware/errors.js');
  const requestId = randomUUID();
  let response;
  const res = {
    status(code) {
      assert.equal(code, 500);
      return this;
    },
    json(body) {
      response = body;
      return this;
    },
  };
  errorHandler(
    new TypeError('private body and token=should-not-be-logged'),
    {
      originalUrl: '/api/private-path-secret?token=private-query-secret',
      method: 'POST',
      requestId,
    },
    res,
    () => {},
  );
  for (let i = 0; i < 50 && !(await ErrorEvent.exists({ lastRequestId: requestId })); i++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  const event = await ErrorEvent.findOne({ lastRequestId: requestId }).lean();
  assert(event);
  assert.equal(event.source, 'api/unknown');
  assert(!JSON.stringify(event).includes('private-'));
  assert(!JSON.stringify(response).includes('private'));
  assert.equal(response.requestId, requestId);
});

test('setup fills a blank backup key once and preserves a working recovery key', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdir, copyFile } = await import('node:fs/promises');
  const root = join(temporary, 'setup-fixture');
  await mkdir(join(root, 'scripts'), { recursive: true });
  await mkdir(join(root, 'server'));
  await copyFile(
    new URL('../../scripts/setup.mjs', import.meta.url),
    join(root, 'scripts/setup.mjs'),
  );
  const path = join(root, 'server', '.env');
  await writeFile(path, 'JWT_SECRET=preserve-existing-secret\nBACKUP_ENCRYPTION_KEY=\n');
  const first = spawnSync(process.execPath, [join(root, 'scripts/setup.mjs')], {
    encoding: 'utf8',
  });
  assert.equal(first.status, 0);
  const initial = await readFile(path, 'utf8');
  const key = /^BACKUP_ENCRYPTION_KEY=(.+)$/m.exec(initial)[1];
  assert.equal(Buffer.from(key, 'base64').length, 32);
  assert(initial.includes('JWT_SECRET=preserve-existing-secret'));
  const second = spawnSync(process.execPath, [join(root, 'scripts/setup.mjs')], {
    encoding: 'utf8',
  });
  assert.equal(second.status, 0);
  assert.equal(await readFile(path, 'utf8'), initial);
});
