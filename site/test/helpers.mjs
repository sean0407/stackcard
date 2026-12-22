import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { localEnv, start } from '../scripts/dev.mjs';
export const env = localEnv();
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(env.url)) throw new Error('測試只能對本機資料庫執行');
process.env.SUPABASE_URL = env.url; process.env.SUPABASE_PUBLISHABLE_KEY = env.anon;
export const dbUrl = env.db;
const opt = { auth: { persistSession: false, autoRefreshToken: false } };
export const anon = createClient(env.url, env.anon, opt);
export const admin = createClient(env.url, env.admin, opt);
/* 測試全部來自同一個位址，會互相用掉次數限制 */
export const sql = q => execFileSync('psql', [dbUrl, '-Atc', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
export const clearHits = () => sql('delete from private.rate_hits');
export async function newUser(meta = {}) {
  const email = `t-${randomUUID()}@example.test`, password = randomUUID();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: meta });
  if (error) throw error;
  const sb = createClient(env.url, env.anon, opt);
  const s = await sb.auth.signInWithPassword({ email, password }); if (s.error) throw s.error;
  return { sb, id: data.user.id, email, session: s.data.session, drop: () => admin.auth.admin.deleteUser(data.user.id) };
}
export async function site() { const srv = await start(0); return { base: 'http://127.0.0.1:' + srv.address().port, close: () => { srv.closeAllConnections(); srv.close(); } }; }
export const save = (u, fields, hidden = [], card = null, extra = {}) => u.sb.rpc('save_card', { p_owner: u.id, p_card: card?.id ?? null, p_version: card?.version ?? null, p_fields: fields, p_hidden: hidden, ...extra }).single();
