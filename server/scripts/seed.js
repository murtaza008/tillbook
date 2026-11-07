/**
 * Load the demo shop into the database in server/.env:
 *   npm run seed -w server -- --yes
 *
 * Wipes every Tillbook collection first (products, sales, users…), so it refuses to run
 * without --yes unless DEMO_MODE is on.
 */
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { resetDemo } from '../src/services/demo.service.js';

const confirmed = process.argv.includes('--yes');
if (!confirmed && !env.DEMO_MODE) {
  console.error(
    `This replaces everything in the "${env.MONGODB_DB}" database with demo data.\n` +
      'Run again with --yes to go ahead: npm run seed -w server -- --yes',
  );
  process.exit(1);
}

await connectDb(env.MONGODB_URI, env.MONGODB_DB);
// Unique indexes (SKU, invoice number…) must exist before the data goes in.
for (const name of mongoose.modelNames()) await mongoose.model(name).createIndexes();

const result = await resetDemo();
console.log(`Demo data loaded into "${env.MONGODB_DB}" in ${result.ms} ms:`);
console.table(Object.fromEntries(Object.entries(result).filter(([k]) => k !== 'ms')));
console.log(
  `Sign in with admin@demo.tillbook.app or staff@demo.tillbook.app / ${env.DEMO_PASSWORD}`,
);
await disconnectDb();
