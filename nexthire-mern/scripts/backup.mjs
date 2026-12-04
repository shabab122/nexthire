import '../server/src/app.js';
import mongoose from 'mongoose';
import { connectDatabase } from '../server/src/config/db.js';
import {
  createEncryptedBackup,
  verifyEncryptedBackup,
  restoreEncryptedBackup,
} from '../server/src/lib/backups.js';
const [action, ...args] = process.argv.slice(2);
const get = (key) => {
  const at = args.indexOf(key);
  return at >= 0 ? args[at + 1] : undefined;
};
try {
  await connectDatabase();
  if (action === 'create') {
    const record = await createEncryptedBackup();
    console.log(
      JSON.stringify({
        backupId: record._id,
        file: record.filename,
        bytes: record.bytes,
        sha256: record.sha256,
      }),
    );
  } else if (action === 'verify') {
    if (!get('--file')) throw new Error('Provide --file with the encrypted backup path.');
    console.log(JSON.stringify(await verifyEncryptedBackup(get('--file'))));
  } else if (action === 'restore') {
    if (!get('--file') || !get('--target-database'))
      throw new Error(
        'Provide --file and --target-database. Restores only into a different empty database.',
      );
    console.log(
      'Restoring into a new empty database. The active/source database is not overwritten.',
    );
    console.log(
      JSON.stringify(
        await restoreEncryptedBackup(get('--file'), { targetDatabase: get('--target-database') }),
      ),
    );
  } else
    throw new Error('Use backup:create, backup:verify or backup:restore. See docs/OPERATIONS.md.');
} catch (error) {
  console.error(
    error.status
      ? error.message
      : 'Backup operation failed. Check configuration, archive key and the target database.',
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
