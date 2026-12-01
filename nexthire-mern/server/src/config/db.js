import mongoose from 'mongoose';
import { env } from './env.js';

// Filters are constructed from allowlisted, validated fields; request objects are never used as filters.
mongoose.set('strictQuery', 'throw');
export async function connectDatabase(uri = env.mongoUri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  // Ensure unique indexes exist before accepting applications or connection requests.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}
