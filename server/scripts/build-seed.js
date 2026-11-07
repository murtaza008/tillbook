/**
 * Rebuild the demo snapshot (server/seed/demo-snapshot.json.gz):
 *   npm run seed:build -w server
 *
 * Runs the real services against a throwaway in-memory MongoDB on a simulated clock (see
 * src/seed/generate.js), then saves every collection. Loading the snapshot later
 * (npm run seed, POST /demo/reset) takes seconds instead of replaying two thousand sales
 * over the network.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const START_DAY = '2026-01-05'; // a Monday
const DAYS = 104; // 14 weeks + 6 days: the loader keeps 97–103 of them, ending today
const OUT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../seed/demo-snapshot.json.gz',
);

const replSet = await MongoMemoryReplSet.create({
  replSet: { count: 1, storageEngine: 'wiredTiger' },
});
Object.assign(process.env, {
  NODE_ENV: 'development',
  LOG_LEVEL: 'warn',
  MONGODB_URI: replSet.getUri(),
  MONGODB_DB: 'tillbook_seed',
  CLIENT_ORIGIN: 'http://localhost:5173',
  JWT_ACCESS_SECRET: 'seed-build-access-secret-long-enough-0123456789',
  JWT_REFRESH_SECRET: 'seed-build-refresh-secret-long-enough-0123456789',
  BCRYPT_ROUNDS: '4',
  DEMO_MODE: 'true',
});

// env.js reads process.env on import, so load the app only now.
const { default: mongoose } = await import('mongoose');
const { generateHistory } = await import('../src/seed/generate.js');
const { SHOP_TIME_ZONE } = await import('../src/seed/data.js');
const { startOfDayIn } = await import('../src/lib/time.js');
const { SNAPSHOT_COLLECTIONS } = await import('../src/services/demo.service.js');

await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB });
await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));

const started = Date.now();
const summary = await generateHistory({
  startDay: START_DAY,
  days: DAYS,
  log: (line) => console.log(`  ${line}`),
});

const collections = {};
for (const [name, model] of Object.entries(SNAPSHOT_COLLECTIONS)) {
  const docs = await model.collection.find({}).toArray();
  // Passwords are set when the snapshot is loaded, never stored in it.
  collections[name] = name === 'users' ? docs.map(({ passwordHash: _hash, ...doc }) => doc) : docs;
}

const snapshot = {
  version: 1,
  startDay: START_DAY,
  days: DAYS,
  timeZone: SHOP_TIME_ZONE,
  startInstant: startOfDayIn(START_DAY, SHOP_TIME_ZONE),
  generatedAt: new Date(),
  summary,
  collections,
};
const json = mongoose.mongo.BSON.EJSON.stringify(snapshot);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, zlib.gzipSync(json, { level: 9 }));

console.log(
  `Built ${path.relative(process.cwd(), OUT)} in ${Math.round((Date.now() - started) / 1000)}s:`,
  summary,
  `${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`,
);
await mongoose.disconnect();
await replSet.stop();
