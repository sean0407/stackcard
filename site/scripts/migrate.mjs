/* 依序套用 db/*.sql，每支一筆交易，套過的不再套。用法：DATABASE_ADMIN_URL=… node scripts/migrate.mjs
   Neon 要用直連網址，不能用帶 -pooler 的，否則鎖和交易可能落在不同連線。 */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
const db = new URL('../db/', import.meta.url);
export async function migrate(url, log = () => {}) {
  const c = new pg.Client(url); await c.connect();
  try {
    await c.query("select pg_advisory_lock(hashtext('stackcard-migrate'))");
    await c.query('create schema if not exists ops'); await c.query('create table if not exists ops.migrations (name text primary key, at timestamptz not null default now())');
    for (const f of readdirSync(db).filter(x => x.endsWith('.sql')).sort()) {
      if ((await c.query('select 1 from ops.migrations where name = $1', [f])).rowCount) continue;
      await c.query('begin');
      try { await c.query(readFileSync(new URL(f, db), 'utf8')); await c.query('insert into ops.migrations (name) values ($1)', [f]); await c.query('commit'); log('已套用 ' + f); }
      catch (e) { await c.query('rollback'); throw new Error(f + '：' + e.message); }
    }
  } finally { await c.end(); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.DATABASE_ADMIN_URL) { console.error('缺少 DATABASE_ADMIN_URL'); process.exit(2); }
  if (/-pooler\./.test(process.env.DATABASE_ADMIN_URL)) { console.error('請改用 Neon 的直連網址（不帶 -pooler）'); process.exit(2); }
  await migrate(process.env.DATABASE_ADMIN_URL, console.log);
}
