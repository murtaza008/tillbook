import mongoose from 'mongoose';

/**
 * Run `fn(session)` in a MongoDB transaction. Everything written with the session
 * commits together or not at all; transient errors are retried by the driver.
 */
export function withTransaction(fn) {
  return mongoose.connection.transaction((session) => fn(session));
}
