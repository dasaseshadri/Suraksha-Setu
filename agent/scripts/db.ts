// Usage: tsx scripts/db.ts migrate | seed | reset
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { loadConfig } from '../src/config.js';

const cfg = loadConfig();
const db = new pg.Pool({ connectionString: cfg.DATABASE_URL });
const root = join(import.meta.dirname, '..', 'db');

async function migrate() {
  await db.query('CREATE TABLE IF NOT EXISTS schema_migration (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await db.query<{ name: string }>('SELECT name FROM schema_migration')).rows.map((r) => r.name));
  for (const file of readdirSync(join(root, 'migrations')).sort()) {
    if (done.has(file)) continue;
    await db.query(readFileSync(join(root, 'migrations', file), 'utf8'));
    await db.query('INSERT INTO schema_migration (name) VALUES ($1)', [file]);
    console.log('applied', file);
  }
}

async function seed() {
  await db.query(readFileSync(join(root, 'seed', 'seed.sql'), 'utf8'));
  console.log('seeded synthetic demo data');
}

const cmd = process.argv[2];
try {
  if (cmd === 'migrate' || cmd === 'reset') await migrate();
  if (cmd === 'seed' || cmd === 'reset') await seed();
  if (!['migrate', 'seed', 'reset'].includes(cmd ?? '')) console.error('usage: tsx scripts/db.ts migrate|seed|reset');
} finally {
  await db.end();
}
