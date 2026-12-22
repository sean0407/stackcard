import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import pg from 'pg';
import { migrate } from '../scripts/migrate.mjs';
import { ADMIN, up } from '../scripts/pg.mjs';
test('每一支資料庫變更都能回滾，再重新套用', async () => {
  await up(); const dir = new URL('../db/rollback/', import.meta.url), files = readdirSync(dir).sort();
  assert.deepEqual(files, readdirSync(new URL('../db/', import.meta.url)).filter(f => f.endsWith('.sql')).sort());
  const c = new pg.Client(ADMIN); await c.connect();
  try {
    for (const f of files.reverse()) { await c.query(readFileSync(new URL(f, dir), 'utf8')); await c.query('delete from ops.migrations where name = $1', [f]); }
    assert.equal((await c.query("select count(*)::int n from pg_class k join pg_namespace s on s.oid = k.relnamespace where s.nspname in ('public', 'private', 'auth', 'app') and k.relkind = 'r'")).rows[0].n, 0);
  } finally { await c.end(); }
  await migrate(ADMIN); await migrate(ADMIN);
});
