import { randomUUID } from 'node:crypto';
import { OperationState } from '../models/Operations.js';
import { HttpError, assert } from './errors.js';

async function stateReady() {
  try {
    await OperationState.updateOne(
      { _id: 'global' },
      { $setOnInsert: { mode: 'normal', maintenanceUntil: new Date(0), writers: [] } },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}
export async function acquireWriteLease() {
  await stateReady();
  const token = randomUUID(),
    now = new Date();
  const state = await OperationState.findOneAndUpdate(
    { _id: 'global', $or: [{ mode: 'normal' }, { maintenanceUntil: { $lte: now } }] },
    [
      {
        $set: {
          mode: 'normal',
          ownerToken: null,
          writers: {
            $concatArrays: [
              {
                $filter: {
                  input: { $ifNull: ['$writers', []] },
                  as: 'writer',
                  cond: { $gt: ['$$writer.expiresAt', now] },
                },
              },
              [{ token, expiresAt: new Date(Date.now() + 120000) }],
            ],
          },
        },
      },
    ],
    { returnDocument: 'after', updatePipeline: true },
  );
  if (!state) {
    const error = new HttpError(
      503,
      'A short backup maintenance window is in progress. Please retry shortly.',
    );
    error.code = 'BACKUP_MAINTENANCE';
    throw error;
  }
  let released = false;
  const timer = setInterval(
    () =>
      OperationState.updateOne(
        { _id: 'global', 'writers.token': token },
        { $set: { 'writers.$.expiresAt': new Date(Date.now() + 120000) } },
      ).catch(() => {}),
    10000,
  );
  timer.unref();
  return async () => {
    if (released) return;
    released = true;
    clearInterval(timer);
    await OperationState.updateOne({ _id: 'global' }, { $pull: { writers: { token } } });
  };
}
export async function withWriteLease(task, { skipIfBusy = false } = {}) {
  let release;
  try {
    release = await acquireWriteLease();
  } catch (error) {
    if (skipIfBusy && error.code === 'BACKUP_MAINTENANCE') return null;
    throw error;
  }
  try {
    return await task();
  } finally {
    await release();
  }
}
export async function writeBarrier(req, res, next) {
  // The legacy company GET can create its initial workspace.
  if (
    !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
    req.path !== '/companies/mine' &&
    !/^\/operations\/backups\/[^/]+\/download$/.test(req.path)
  )
    return next();
  const release = await acquireWriteLease();
  const originalEnd = res.end;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    release().catch(() => console.error('Write lease cleanup will expire automatically.'));
  };
  res.end = function (...args) {
    try {
      return originalEnd.apply(this, args);
    } finally {
      finish();
    }
  };
  res.once('finish', finish);
  next();
}
export async function withMaintenance(task, { waitMs = 120000 } = {}) {
  await stateReady();
  const token = randomUUID(),
    now = new Date();
  const state = await OperationState.findOneAndUpdate(
    { _id: 'global', $or: [{ mode: 'normal' }, { maintenanceUntil: { $lte: now } }] },
    {
      $set: { mode: 'backup', ownerToken: token, maintenanceUntil: new Date(Date.now() + 120000) },
    },
    { returnDocument: 'after' },
  );
  assert(state, 409, 'Another backup is already running.');
  const timer = setInterval(
    () =>
      OperationState.updateOne(
        { _id: 'global', ownerToken: token },
        { $set: { maintenanceUntil: new Date(Date.now() + 120000) } },
      ).catch(() => {}),
    10000,
  );
  timer.unref();
  try {
    const deadline = Date.now() + waitMs;
    while (true) {
      const current = await OperationState.findById('global').lean();
      assert(
        current?.ownerToken === token &&
          current.mode === 'backup' &&
          current.maintenanceUntil > new Date(),
        503,
        'Backup maintenance lease was lost.',
      );
      if (!current.writers?.some((writer) => new Date(writer.expiresAt) > new Date())) break;
      assert(
        Date.now() < deadline,
        503,
        'Active writes did not finish in time. Retry the backup later.',
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const result = await task();
    const current = await OperationState.findById('global').lean();
    assert(
      current?.ownerToken === token &&
        current.mode === 'backup' &&
        current.maintenanceUntil > new Date(),
      503,
      'Backup maintenance lease was lost.',
    );
    return result;
  } finally {
    clearInterval(timer);
    await OperationState.updateOne(
      { _id: 'global', ownerToken: token },
      { $set: { mode: 'normal', maintenanceUntil: new Date(0) }, $unset: { ownerToken: 1 } },
    );
  }
}
