/* 測試用的資料庫入口。sb 直接用資料庫身分下指令（不經過網站），專門驗證資料庫自己擋不擋得住。 */
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { start } from '../scripts/dev.mjs';
import { ADMIN, runner, up } from '../scripts/pg.mjs';
export const dbUrl = ADMIN;
await up();
const web = runner(), owner = runner(ADMIN);
const id = k => { if (!/^[a-z_]+$/.test(k)) throw new Error('欄位名稱不對 ' + k); return k; };
const val = (k, v) => /fields$/.test(k) ? JSON.stringify(v) : v;

function client(exec, schema = 'public') {
  const query = table => {
    const q = { kind: 'select', cols: '*', where: [], tail: '', params: [], one: false }, P = v => '$' + q.params.push(v);
    const set = o => { q.set = Object.entries(o).map(([k, v]) => [id(k), P(val(k, v))]); };
    const run = async () => {
      const t = `${id(schema)}.${id(table)}`, w = q.where.length ? ' where ' + q.where.join(' and ') : '', ret = q.ret ? ` returning ${q.cols}` : '';
      const text = q.kind === 'select' ? `select ${q.cols} from ${t}${w}${q.tail}` : q.kind === 'delete' ? `delete from ${t}${w}${ret}`
        : q.kind === 'update' ? `update ${t} set ${q.set.map(x => x.join(' = ')).join(', ')}${w}${ret}` : `insert into ${t} (${q.set.map(x => x[0])}) values (${q.set.map(x => x[1])})${ret}`;
      return finish(exec({ text, params: q.params }), q.one);
    };
    const api = {
      select(c = '*') { q.cols = c; q.ret = q.kind !== 'select'; return api; }, insert(o) { q.kind = 'insert'; set(o); return api; }, update(o) { q.kind = 'update'; set(o); return api; }, delete() { q.kind = 'delete'; return api; },
      eq(k, v) { q.where.push(`${id(k)} = ${P(v)}`); return api; }, in(k, v) { q.where.push(`${id(k)}::text = any(${P(v)}::text[])`); return api; },
      order(k) { q.tail += ` order by ${id(k)}`; return api; }, limit(n) { q.tail += ` limit ${+n}`; return api; }, single() { q.one = true; return api; }, then: (a, b) => run().then(a, b)
    };
    return api;
  };
  const rpc = (fn, args = {}) => {
    const keys = Object.keys(args); let one = false;
    const go = async () => {
      const r = await finish(exec({ text: `select * from public.${id(fn)}(${keys.map((k, i) => `${id(k)} => $${i + 1}`)})`, params: keys.map(k => val(k, args[k])) }), false);
      if (r.error) return r; const x = r.data[0];
      if (x && Object.keys(x).length === 1 && fn in x) return { data: x[fn], error: null };
      return { data: one ? x ?? null : r.data, error: null };
    };
    const api = { single() { one = true; return api; }, then: (a, b) => go().then(a, b) }; return api;
  };
  return { from: query, rpc, schema: s => client(exec, s) };
}
async function finish(p, one) {
  try { const rows = await p; return one && rows.length !== 1 ? { data: null, error: { code: 'rows', message: 'rows ' + rows.length } } : { data: one ? rows[0] : rows, error: null }; }
  catch (e) { return { data: null, error: { code: e.code, message: e.message, detail: e.detail } }; }
}
const as = token => async s => (await web([{ text: 'select app.begin($1, $2, null)', params: [token, ''] }, { text: `select set_config('role', case when auth.uid() is null then 'anon' else 'authenticated' end, true)`, params: [] }, s]))[2];
export const anon = client(as(null)), admin = client(async s => (await owner([s]))[0]);
/* 測試全部來自同一個位址，會互相用掉次數限制 */
export const sql = q => execFileSync('psql', [dbUrl, '-Atc', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
export const clearHits = () => sql('delete from private.rate_hits');
export async function newUser({ name = '' } = {}) {
  const sub = 't-' + randomUUID(), email = sub + '@example.test';
  const [[{ t: token }]] = await owner([{ text: 'select app.sign_in($1, $2, $3, null) as t', params: [sub, email, name] }]);
  const [[u]] = await owner([{ text: 'select id from auth.users where google_sub = $1', params: [sub] }]);
  return { sb: client(as(token)), id: u.id, sub, email, token, drop: () => owner([{ text: 'delete from auth.users where id = $1', params: [u.id] }]) };
}
export async function site() { const srv = await start(0); return { base: 'http://127.0.0.1:' + srv.address().port, close: () => { srv.closeAllConnections(); srv.close(); } }; }
export const save = (u, fields, hidden = [], card = null, extra = {}) => u.sb.rpc('save_card', { p_owner: u.id, p_card: card?.id ?? null, p_version: card?.version ?? null, p_fields: fields, p_hidden: hidden, ...extra }).single();
