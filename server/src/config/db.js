import mongoose from 'mongoose';
import Answer from '../models/Answer.js';
import Participant from '../models/Participant.js';
import Result from '../models/Result.js';
import { env } from './env.js';

export async function connectDB() {
  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not configured.');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(env.MONGODB_URI, {
    dbName: env.MONGODB_DB_NAME,
  });

  // Ensure 1-day TTL indexes on student data collections are active
  await Promise.all([
    Participant.syncIndexes(),
    Answer.syncIndexes(),
    Result.syncIndexes(),
  ]);

  console.log(`Connected to MongoDB database: ${mongoose.connection.name}`);
}
