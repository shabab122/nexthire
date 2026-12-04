import { createHash } from 'node:crypto';
import { ErrorEvent } from '../models/Operations.js';
export async function recordOperationalError({
  code = 'INTERNAL_ERROR',
  source = 'worker',
  method = '',
  status = 500,
  requestId = '',
}) {
  // Codes/routes only: never persist bodies, query strings, credentials or stacks.
  const safeCode = String(code)
    .replace(/[^A-Za-z0-9_.-]/g, '_')
    .slice(0, 80);
  const safeSource = String(source)
    .replace(/[^A-Za-z0-9_/:.-]/g, '_')
    .slice(0, 120);
  const fingerprint = createHash('sha256')
    .update(safeCode + ':' + safeSource + ':' + method + ':' + status)
    .digest('hex');
  const now = new Date();
  try {
    await ErrorEvent.updateOne(
      { fingerprint },
      {
        $setOnInsert: { firstSeen: now },
        $set: {
          code: safeCode,
          source: safeSource,
          method,
          status,
          lastSeen: now,
          lastRequestId: requestId,
          expiresAt: new Date(Date.now() + 90 * 86400000),
          resolvedAt: null,
        },
        $inc: { count: 1 },
      },
      { upsert: true },
    );
  } catch {
    console.error('Operational event could not be persisted.');
  }
}
