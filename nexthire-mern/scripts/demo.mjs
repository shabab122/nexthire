import { randomBytes } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';

if (process.env.NODE_ENV === 'production')
  throw new Error('Temporary demo mode is only available for local development.');
process.env.NODE_ENV = 'development';
process.env.JWT_SECRET ||= randomBytes(48).toString('hex');
const mongo = await MongoMemoryServer.create({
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
process.env.MONGODB_URI = mongo.getUri('nexthire_demo');
const [{ connectDatabase }, { seedDemo }, { app }, mongoose] = await Promise.all([
  import('../server/src/config/db.js'),
  import('../server/src/seed-data.js'),
  import('../server/src/app.js'),
  import('mongoose'),
]);
await connectDatabase();
await seedDemo();
const { migrateApplicationHistory } = await import('../server/src/lib/application-workflow.js');
await migrateApplicationHistory();
const { startNotificationWorker } = await import('../server/src/lib/notifications.js');
const { migratePublishedDates } = await import('../server/src/lib/discovery.js');
const { startActivityWorker } = await import('../server/src/lib/activity-worker.js');
await migratePublishedDates();
const stopActivity = startActivityWorker();
// Backup schedules are opt-in; the temporary demo does not start scheduled backups.
const stopNotifications = startNotificationWorker();
const port = Number(process.env.PORT || 5000);
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`NextHire demo API running on http://localhost:${port}`);
  console.log(
    'Temporary MongoDB: all changes reset when this process stops. First run downloads a MongoDB binary.',
  );
  console.log('Candidate: candidate@example.com / Candidate123!');
  console.log('Recruiter: recruiter@example.com / Recruiter123!');
  console.log('Admin: admin@example.com / Admin123!');
});
server.on('error', async (error) => {
  console.error(error.message);
  await mongo.stop();
  process.exit(1);
});
let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  const timer = setTimeout(() => process.exit(1), 10000);
  timer.unref();
  server.close(async () => {
    await stopActivity();
    await stopNotifications();
    await mongoose.default.disconnect();
    await mongo.stop();
    clearTimeout(timer);
    process.exit(0);
  });
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
