import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { guardOrigin } from './middleware/auth.js';
import { errorHandler } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';
import { passwordsRouter } from './routes/passwords.js';
import { companiesRouter } from './routes/companies.js';
import { adminRouter } from './routes/admin.js';
import { verificationRouter } from './routes/verification.js';
import { filesRouter } from './routes/files.js';
import { notificationsRouter } from './routes/notifications.js';
import { hiringRouter } from './routes/hiring.js';
import { interviewsRouter } from './routes/interviews.js';
import { messagingRouter } from './routes/messaging.js';
import { discoveryRouter } from './routes/discovery.js';
import { jobsRouter } from './routes/jobs.js';
import { applicationsRouter } from './routes/applications.js';
import { dashboardRouter } from './routes/dashboard.js';
import { peopleRouter } from './routes/people.js';
import { Contact } from './models/Contact.js';
import { validate, contactSchema } from './lib/validation.js';
import { HttpError } from './lib/errors.js';
import { randomUUID } from 'node:crypto';
import { writeBarrier, withWriteLease } from './lib/operation-state.js';
import { analyticsRouter } from './routes/analytics.js';
import { cvRouter } from './routes/cv.js';
import { billingRouter, billingProviderRouter } from './routes/billing.js';
import { operationsRouter } from './routes/operations.js';
import { emailVerificationRouter } from './routes/email-verification.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', env.trustProxy);
app.use(
  helmet({
    contentSecurityPolicy: { directives: { imgSrc: ["'self'", 'https:', 'data:'] } },
    referrerPolicy: { policy: 'no-referrer' },
  }),
);
app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || env.origins.includes(origin));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: '128kb' }));
app.use(cookieParser());
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.set('X-Request-ID', req.requestId);
  next();
});
app.use(
  '/api/billing/provider',
  rateLimit({ windowMs: 60000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }),
  express.urlencoded({ extended: false, limit: '32kb', parameterLimit: 100 }),
  billingProviderRouter,
);
app.use('/api', guardOrigin, (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 600,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many requests. Please wait a few minutes.' },
  }),
);
app.get('/api/health', (_req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'unavailable',
    database: connected ? 'connected' : 'disconnected',
  });
});
app.use('/api', writeBarrier);
app.use('/api/analytics', analyticsRouter);
app.use('/api/cv', cvRouter);
app.use('/api/billing', billingRouter);
app.use('/api/operations', operationsRouter);
app.use('/api/auth', authRouter);
app.use('/api/auth', passwordsRouter);
app.use('/api/auth', emailVerificationRouter);
app.use('/api/companies', companiesRouter);
app.use('/api/admin', adminRouter);
app.use('/api/verification', verificationRouter);
app.use('/api/files', filesRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/hiring', hiringRouter);
app.use('/api/interviews', interviewsRouter);
app.use('/api/messaging', messagingRouter);
app.use('/api/discovery', discoveryRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api/applications', applicationsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/people', peopleRouter);
app.post(
  '/api/contact',
  rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 8,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { message: 'Too many messages. Please try again in an hour.' },
  }),
  async (req, res) => {
    const data = validate(contactSchema, req.body);
    await Contact.create(data);
    res
      .status(201)
      .json({ message: 'Your message has been received. Thank you for reaching out.' });
  },
);
app.use('/api', (_req, _res, next) => next(new HttpError(404, 'API endpoint not found.')));
const clientDist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
if (existsSync(`${clientDist}/index.html`)) {
  app.use(express.static(clientDist, { maxAge: '1h', index: false }));
  app.get('/{*path}', (_req, res) =>
    res.sendFile(`${clientDist}/index.html`, { headers: { 'Cache-Control': 'no-cache' } }),
  );
}
app.use((_req, _res, next) => next(new HttpError(404, 'Page not found.')));
app.use(errorHandler);
