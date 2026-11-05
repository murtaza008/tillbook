/**
 * Recalculate every product's stock from the ledger and report mismatches.
 *
 *   npm run reconcile -w server            # report only (exit code 1 if anything is off)
 *   npm run reconcile -w server -- --fix   # also overwrite cached stock with the ledger total
 */
import { connectDb, disconnectDb } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { reconcileStock } from '../src/services/ledger.service.js';

const fix = process.argv.includes('--fix');

await connectDb(env.MONGODB_URI, env.MONGODB_DB);
try {
  const result = await reconcileStock({ fix });
  console.warn(`Checked ${result.checked} products.`);
  if (result.mismatches.length === 0) {
    console.warn('Stock matches the ledger for every product.');
  } else {
    console.table(
      result.mismatches.map((m) => ({
        product: m.name,
        id: m.product,
        cached: m.cached,
        ledger: m.ledger,
        difference: m.cached - m.ledger,
      })),
    );
    console.warn(
      fix
        ? `Fixed ${result.fixed} product(s): cached stock now equals the ledger.`
        : `${result.mismatches.length} mismatch(es). Run again with --fix to correct them.`,
    );
  }
  process.exitCode = result.mismatches.length > 0 && !fix ? 1 : 0;
} finally {
  await disconnectDb();
}
