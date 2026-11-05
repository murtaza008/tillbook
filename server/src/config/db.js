import mongoose from 'mongoose';
import { logger } from '#src/lib/logger.js';

mongoose.set('strictQuery', true);

export async function connectDb(uri, dbName) {
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Copy server/.env.example to server/.env and add it.');
  }
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 15_000 });
  logger.info({ db: mongoose.connection.name }, 'MongoDB connected');
}

export function disconnectDb() {
  return mongoose.disconnect();
}
