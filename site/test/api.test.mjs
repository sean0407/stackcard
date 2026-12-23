import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { clearHits, newUser, save, site, sql } from './helpers.mjs';
import { fake } from '../scripts/dev.mjs';
import { WEB } from '../scripts/pg.mjs';
import { SECURITY } from '../src/headers.js';
let web; before(async () => { web = await site(); }); after(() => web.close()); beforeEach(clearHits);
const jar = r => Object.fromEntries(r.headers.getSetCookie().map(c => c.split(';')[0].split(/=(.*)/s).slice(0, 2)));
const get = (p, cookie = '') => fetch(p.startsWith('http') ? p : web.base + p, { redirect: 'manual', headers: { cookie } });
const post = (name, body = {}, h = {}) => fetch(`${web.base}/api/${name}`, { method: 'POST', headers: { origin: web.base, 'content-type': 'application/json', ...h }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const by = u => ({ cookie: '__Host-sc=' + (u.token ?? u) });
async function login(old = '') { // 走完整個登入流程，回傳最後一個回應
  const a = await get('/auth/login'), flow = '__Host-oauth=' + jar(a)['__Host-oauth'], b = await get(a.headers.get('location'));
  return { back: b.headers.get('location'), flow, res: await get(b.headers.get('location'), flow + (old && '; __Host-sc=' + old)) };
}

test('Google 登入：cookie 設定正確，資料庫不存登入碼原文，換 Email 仍是同一人', async () => {
  const sub = 'g-' + randomUUID(); fake.who = { sub, email: 'one@example.test', name: '登入測試', email_verified: true };
  const { res } = await login(); assert.equal(res.headers.get('location'), '/');
  const raw = res.headers.getSetCookie().find(c => c.startsWith('__Host-sc=')); for (const x of ['Path=/', 'Secure', 'HttpOnly', 'SameSite=Lax']) assert.ok(raw.includes(x), x);
  assert.match(res.headers.getSetCookie().find(c => c.startsWith('__Host-draft=')), /Max-Age=0/, '沒有先填名片時，舊的編號要一起清掉');
  const t = jar(res)['__Host-sc'], me = (await (await post('me', {}, by(t))).json()).data; assert.deepEqual([me.email, me.name], ['one@example.test', '登入測試']);
  assert.equal(sql(`select count(*) from auth.sessions where token_hash::text like '%${t}%'`), '0');
  fake.who.email = 'two@example.test'; const t2 = jar((await login(t)).res)['__Host-sc'], m2 = (await (await post('me', {}, by(t2))).json()).data;
  assert.equal(m2.id, me.id); assert.equal(m2.email, 'two@example.test'); assert.equal((await (await post('me', {}, by(t))).json()).data, null, '重新登入後舊的登入碼失效');
  fake.who = { sub: 'g-' + randomUUID(), email: 'x@example.test', name: '', email_verified: false }; const t3 = jar((await login()).res)['__Host-sc']; assert.equal((await (await post('me', {}, by(t3))).json()).data.email, '', '沒驗證過的 Email 不採用');
  const out = await post('logout', {}, by(t2)); assert.match(out.headers.getSetCookie()[0], /Max-Age=0/); assert.equal((await (await post('me', {}, by(t2))).json()).data, null);
  sql(`update auth.sessions set expires_at = now() - interval '1 second' where user_id = (select id from auth.users where google_sub = '${fake.who.sub}')`); assert.equal((await (await post('me', {}, by(t3))).json()).data, null, '過期就失效');
});
test('Google 登入：竄改、取消、重放都不會登入', async () => {
  const no = r => { assert.equal(r.headers.get('location'), '/?error=login'); assert.ok(!jar(r)['__Host-sc']); };
  fake.who = { sub: 'g-' + randomUUID(), email: 'x@example.test', name: 'x', email_verified: true };
  try { for (const bad of [{ aud: '別的網站' }, { iss: 'https://evil.example' }, { exp: 1 }, { exp: undefined }, { nonce: 'x' }, { sub: '' }, { sub: 5 }]) { fake.tamper = x => ({ ...x, ...bad }); no((await login()).res); } } finally { fake.tamper = x => x; }
  const a = await get('/auth/login'), flow = '__Host-oauth=' + jar(a)['__Host-oauth'], back = (await get(a.headers.get('location'))).headers.get('location');
  no(await get(back)); no(await get(back.replace(/state=[^&]+/, 'state=x'), flow)); no(await get('/auth/callback?error=access_denied', flow)); no(await get('/auth/callback', flow));
  assert.equal((await get(back, flow)).headers.get('location'), '/'); no(await get(back, flow));
});
test('只收自己網站送來的請求，也只能叫用清單上的動作', async () => {
  const u = await newUser();
  try {
    for (const h of [{ origin: 'https://evil.example' }, { origin: 'null' }, { origin: '' }, { 'content-type': 'text/plain' }]) assert.equal((await post('my_card', {}, { ...by(u), ...h })).status, 403);
    assert.equal((await get('/api/my_card', '__Host-sc=' + u.token)).status, 405);
    for (const n of ['constructor', '__proto__', 'toString', 'app.sign_in', '']) assert.equal((await post(n, {}, by(u))).status, 404, n);
    for (const b of ['', '[]', 'null', '1', '{']) assert.equal((await post('my_card', b, by(u))).status, 400, b);
    assert.equal((await post('save_card', { p_owner: u.id, p_fields: { name: 'x'.repeat(40000) } }, by(u))).status, 413);
  } finally { await u.drop(); }
});
test('頁面帳號和登入帳號不同時一律拒絕；錯誤不帶出內部內容', async () => {
  const A = await newUser(), B = await newUser(); const a = (await save(A, { name: '甲' })).data;
  const err = async (r, s, e) => { assert.equal(r.status, s); assert.deepEqual(await r.json(), { error: e }); };
  try {
    for (const n of ['my_card', 'contacts', 'blocks']) await err(await post(n, { status: 'kept', n: 5 }, { ...by(B), 'x-as': A.id }), 400, 'account_changed');
    await err(await post('my_card', {}, { 'x-as': A.id }), 400, 'account_changed'); await err(await post('my_card', {}, { ...by(A), 'x-as': "x' or 1=1" }), 400, 'bad_input');
    for (const n of ['my_card', 'contacts', 'blocks', 'keep', 'unblock', 'save_card', 'rotate_card_slug', 'delete_contact', 'block_contact', 'exchange_cards']) await err(await post(n, { status: 'kept', n: 1, id: a.id, p_card: a.id, p_contact: a.id, p_owner: A.id, p_fields: { name: 'x' } }), 401, 'signed_out');
    await err(await post('save_card', { p_owner: A.id, p_card: a.id, p_version: 1, p_fields: { name: 'x', evil: '1' } }, by(A)), 400, 'bad_input'); await err(await post('keep', { id: 'abc' }, by(A)), 400, 'bad_input'); await err(await post('save_card', { p_owner: A.id, p_card: a.id, p_version: 1, p_fields: { name: 'x' }, p_hidden: 'x' }, by(A)), 400, 'bad_input');
    assert.equal((await (await post('rotate_card_slug', { p_card: a.id }, by(B))).json()).data, null); assert.equal((await (await post('mine', {}, by(B))).json()).data.id, B.id);
  } finally { await A.drop(); await B.drop(); }
});
test('網站用的資料庫身分，自己讀不到任何資料，也不能升級權限', async () => {
  const c = new pg.Client(WEB); await c.connect();
  try {
    for (const q of ['select * from public.my_cards', 'select * from public.contacts', 'select * from auth.users', 'select * from auth.sessions', 'select * from private.reports', 'select private.caller()', 'set role owner', 'create table public.x (a int)']) await assert.rejects(c.query(q), { code: '42501' }, q);
    await c.query('set role authenticated'); assert.equal((await c.query('select id from public.my_cards')).rowCount, 0); for (const q of ['select app.begin(null, null, null)', "select app.sign_in('a', 'b', 'c', null)", 'select * from auth.sessions']) await assert.rejects(c.query(q), { code: '42501' }, q);
  } finally { await c.end(); }
});
test('安全標頭：伺服器回應和靜態檔案一致', async () => {
  const f = Object.fromEntries(readFileSync(new URL('../public/_headers', import.meta.url), 'utf8').trim().split('\n').slice(1).map(l => l.trim().split(/: (.*)/s).slice(0, 2))); assert.deepEqual(f, SECURITY);
  for (const r of [await get('/'), await get('/c/x'), await get('/auth/login'), await get('/api/me')]) for (const [k, v] of Object.entries(SECURITY)) assert.equal(r.headers.get(k), v, k);
  const r = await get('/c/abc/?a=1'); assert.equal(r.status, 308); assert.equal(r.headers.get('location'), '/c/abc?a=1');
});
test('資料庫連不上：名片頁給說明，API 不洩漏原因', async () => {
  const { handle } = await import('../src/app.js'); const run = async () => { throw Object.assign(new Error('postgres://secret'), { code: 'ECONNREFUSED' }); };
  const a = await handle(new Request('https://x.test/c/AAAAAAAAAAAAAAAA'), { run }), b = await handle(new Request('https://x.test/api/me', { method: 'POST', headers: { origin: 'https://x.test', 'content-type': 'application/json' }, body: '{}' }), { run });
  assert.equal(a.status, 503); assert.equal(b.status, 500); for (const r of [a, b]) assert.ok(!(await r.text()).includes('secret'));
});
test('審查：兩個分頁同時登入，舊的回應不會打斷新的登入；登入後記得要回去的名片', async () => {
  fake.who = { sub: 'g-' + randomUUID(), email: 'x@example.test', name: 'x', email_verified: true };
  const a = await get('/auth/login'), b = await get('/auth/login?next=AAAAAAAAAAAAAAAA'), flow = '__Host-oauth=' + jar(b)['__Host-oauth'];
  const old = await get((await get(a.headers.get('location'))).headers.get('location'), flow); assert.equal(old.headers.get('location'), '/?error=login'); assert.deepEqual(old.headers.getSetCookie(), []);
  assert.equal((await get((await get(b.headers.get('location'))).headers.get('location'), flow)).headers.get('location'), '/?next=AAAAAAAAAAAAAAAA');
  const c = await get('/auth/login?next=' + encodeURIComponent('//evil.example')); assert.equal((await get((await get(c.headers.get('location'))).headers.get('location'), '__Host-oauth=' + jar(c)['__Host-oauth'])).headers.get('location'), '/');
});
test('審查：沒有標明長度的大內容，讀到上限就停', async () => {
  const { handle } = await import('../src/app.js'); let sent = 0; const chunk = new TextEncoder().encode('名'.repeat(3000));
  const body = new ReadableStream({ pull(c) { if (++sent > 100) c.close(); else c.enqueue(chunk); } });
  const r = await handle(new Request('https://x.test/api/me', { method: 'POST', duplex: 'half', body, headers: { origin: 'https://x.test', 'content-type': 'application/json' } }), { run: async () => assert.fail('不該碰資料庫') });
  assert.equal(r.status, 413); assert.ok(sent < 10, '送了 ' + sent);
});
test('審查：資料庫變更用和 Neon 一樣、不是超級使用者的管理身分套用', () => {
  assert.equal(sql('select rolsuper from pg_roles where rolname = current_user'), 'f');
});
