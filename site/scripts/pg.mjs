/* 本機資料庫：在 site/.pg 起一個只給 Stackcard 用的 PostgreSQL，不用 Docker，也不碰其他專案。
   設了 STACKCARD_PG_EXTERNAL 就用已經開好的（GitHub Actions）。 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrate } from './migrate.mjs';
const dir = fileURLToPath(new URL('../.pg', import.meta.url)), PORT = +process.env.STACKCARD_PG_PORT || 55439, sh = (c, a) => execFileSync(c, a, { stdio: 'ignore', env: { ...process.env, LC_ALL: 'C' } });
const url = (user, db = 'stackcard') => `postgres://${user}@127.0.0.1:${PORT}/${db}`;
export const ADMIN = url('owner'), WEB = url('web');
/* owner 比照 Neon 的管理身分：能建身分、能略過資料列規則，但不是超級使用者。這樣才測得出正式環境會不會缺權限 */
export async function up() {
  if (!process.env.STACKCARD_PG_EXTERNAL) {
  if (!existsSync(dir + '/PG_VERSION')) sh('initdb', ['-D', dir, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C']);
  try { sh('pg_ctl', ['-D', dir, 'status']); } catch { sh('pg_ctl', ['-D', dir, '-w', '-l', dir + '/log', '-o', `-p ${PORT} -c listen_addresses=127.0.0.1 -c unix_socket_directories= -c fsync=off`, 'start']); }
  }
  const c = new pg.Client(url('postgres', 'postgres')); await c.connect();
  try {
    if (!(await c.query("select 1 from pg_roles where rolname = 'owner'")).rowCount) await c.query('create role owner login nosuperuser createrole createdb bypassrls');
    if (!(await c.query("select 1 from pg_database where datname = 'stackcard'")).rowCount) await c.query('create database stackcard owner owner');
  } finally { await c.end(); }
  await migrate(ADMIN);
}
/* 和 worker.js 的 runner 同樣的介面：一批語句一筆交易，只用 web 身分 */
export function runner(connectionString = WEB) {
  const pool = new pg.Pool({ connectionString, max: 20, idleTimeoutMillis: 500, allowExitOnIdle: true });
  const run = async list => {
    const c = await pool.connect(); let gone;
    try { await c.query('begin'); const out = []; for (const s of list) out.push((await c.query(s.text, s.params)).rows); await c.query('commit'); return out; }
    catch (e) { await c.query('rollback').catch(x => { gone = x; }); throw e; } finally { c.release(gone); }
  };
  run.end = () => pool.end(); return run;
}
