import { OperationSettings, BackupRecord } from '../models/Operations.js';
import { createEncryptedBackup, applyBackupRetention } from './backups.js';
import { features } from '../config/features.js';
export function startBackupWorker() {
  let stopped = false,
    inFlight = null;
  const tick = () => {
    if (stopped || inFlight || !features.backupKey) return;
    inFlight = (async () => {
      const settings = await OperationSettings.findById('global');
      if (!settings?.backupIntervalHours) return;
      const cutoff = new Date(Date.now() - settings.backupIntervalHours * 3600000);
      const claim = await OperationSettings.findOneAndUpdate(
        {
          _id: 'global',
          backupIntervalHours: settings.backupIntervalHours,
          $or: [{ lastScheduledAt: { $exists: false } }, { lastScheduledAt: { $lte: cutoff } }],
        },
        { $set: { lastScheduledAt: new Date() } },
        { returnDocument: 'after' },
      );
      if (!claim) return;
      if (
        await BackupRecord.exists({
          status: { $in: ['queued', 'creating'] },
          createdAt: { $gte: new Date(Date.now() - 10 * 60000) },
        })
      )
        return;
      await createEncryptedBackup({ kind: 'scheduled' });
      await applyBackupRetention(settings.retention);
    })()
      .catch(() => console.error('Scheduled backup could not complete. Review Operations.'))
      .finally(() => {
        inFlight = null;
      });
  };
  const timer = setInterval(tick, 60000);
  timer.unref();
  tick();
  return async () => {
    stopped = true;
    clearInterval(timer);
    await inFlight;
  };
}
