import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { pool } from './db.js';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'db');

async function main() {
  await pool.query(readFileSync(join(dir, 'schema.sql'), 'utf8'));
  console.log('Schema applied.');
  if (process.argv.includes('--seed')) {
    await pool.query(readFileSync(join(dir, 'seed.sql'), 'utf8'));
    console.log('Demo data seeded.');
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
