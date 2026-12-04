import { recordOperationalError } from '../lib/monitoring.js';
export function errorHandler(error, req, res, _next) {
  if (error.code === 'BACKUP_MAINTENANCE')
    return res
      .status(503)
      .set('Retry-After', '2')
      .json({ message: error.message, requestId: req.requestId });

  if (error.code === 'LIMIT_FILE_SIZE')
    return res.status(413).json({
      message: 'This file is too large. CVs can be up to 5 MB; profile photos up to 3 MB.',
    });
  if (error.name === 'MulterError')
    return res
      .status(400)
      .json({ message: 'Upload one file using the file field, without additional form fields.' });
  if (error.code === 11000)
    return res.status(409).json({ message: 'This record already exists. Refresh and try again.' });
  if (error.type === 'entity.parse.failed')
    return res.status(400).json({ message: 'The request contains invalid JSON.' });
  if (error.type === 'entity.too.large')
    return res.status(413).json({ message: 'This request is too large.' });
  if (error.name === 'CastError' || error.name === 'ValidationError')
    return res.status(400).json({ message: 'One or more values are invalid.' });
  if (error.name === 'MongooseServerSelectionError')
    return res.status(503).json({ message: 'Database is unavailable. Please try again shortly.' });
  const status = error.status || 500;
  if (status >= 500) {
    const code = [
      'HttpError',
      'MongoServerError',
      'MongooseServerSelectionError',
      'TypeError',
      'Error',
    ].includes(error.name)
      ? error.name
      : 'INTERNAL_ERROR';
    const areas = new Set([
      'auth',
      'companies',
      'admin',
      'verification',
      'files',
      'notifications',
      'hiring',
      'interviews',
      'messaging',
      'discovery',
      'jobs',
      'applications',
      'dashboard',
      'people',
      'contact',
      'analytics',
      'cv',
      'billing',
      'operations',
    ]);
    const segment = String(req.originalUrl || '')
      .split('?')[0]
      .split('/')[2];
    const area = areas.has(segment) ? segment : 'api';
    const route = typeof req.route?.path === 'string' ? req.route.path : '/unknown';
    void recordOperationalError({
      code,
      source: area + route,
      method: req.method,
      status,
      requestId: req.requestId,
    });
    console.error('Request failed:', code, req.requestId);
  }
  res
    .status(status)
    .json({
      message: status >= 500 ? 'Something went wrong. Please try again.' : error.message,
      ...(status >= 500 ? { requestId: req.requestId } : {}),
    });
}
