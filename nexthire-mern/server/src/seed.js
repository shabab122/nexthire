import mongoose from 'mongoose';
import { env } from './config/env.js';
import { connectDatabase } from './config/db.js';
import { seedDemo } from './seed-data.js';
import { migrateLegacyCompanies } from './lib/companies.js';
import { migrateApplicationHistory } from './lib/application-workflow.js';

try {
  if (env.production)
    throw new Error(
      'Demo seeding is disabled in production because it creates known test credentials.',
    );
  await connectDatabase();
  await seedDemo();
  await migrateLegacyCompanies();
  await migrateApplicationHistory();
  console.log('Demo data is ready. Existing records were preserved.');
  console.log('Candidate: candidate@example.com / Candidate123!');
  console.log('Recruiter: recruiter@example.com / Recruiter123!');
  console.log('Admin: admin@example.com / Admin123!');
  console.log(
    'All companies, community profiles, salaries, and the sample application are fictional demo content.',
  );
} catch (error) {
  console.error('Seed failed:', error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
