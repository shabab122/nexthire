import mongoose from 'mongoose';
import { app } from './app.js';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { migrateLegacyCompanies } from './lib/companies.js';
import { migrateApplicationHistory } from './lib/application-workflow.js';
import { startNotificationWorker } from './lib/notifications.js';
import { startActivityWorker } from './lib/activity-worker.js';
import { migratePublishedDates } from './lib/discovery.js';
import { startBackupWorker } from './lib/operations-worker.js';

try {
  await connectDatabase();
  await migrateLegacyCompanies();
  await migrateApplicationHistory();
  await migratePublishedDates();
  const stopBackups = startBackupWorker();
  const stopActivity = startActivityWorker();
  const stopNotifications = startNotificationWorker();
  const server = app.listen(env.port, '0.0.0.0', () =>
    console.log(`NextHire API: http://localhost:${env.port} | MongoDB connected`),
  );
  server.on('error', (error) => {
    console.error('Server could not start:', error.message);
    process.exit(1);
  });
  let shuttingDown = false;
  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    const timer = setTimeout(() => process.exit(1), 10000);
    timer.unref();
    server.close(async () => {
      await stopBackups();
      await stopActivity();
      await stopNotifications();
      await mongoose.disconnect();
      clearTimeout(timer);
      process.exit(0);
    });
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch (error) {
  console.error('Startup failed:', error.message);
  console.error(
    'Check server/.env and make sure MongoDB is running. No MongoDB? Use npm run dev:demo.',
  );
  process.exit(1);
}
