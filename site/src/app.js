/* 網站的伺服器部分。正式環境（worker.js）與本機（scripts/dev.mjs）跑同一份。 */
import { OPS, act } from './api.js';
import { FILLED, GOOGLE, SESSION, callback, cookie, login, setCookie } from './auth.js';
import { cardPage } from './card.js';
import { SECURITY } from './headers.js';

const json = (status, body, h) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h } });
const MAX = 32768, UUID = /^[0-9a-f-]{36}$/i;

/* 邊讀邊算位元組，超過就停，不先把整包收進記憶體 */
async function text(req) {
  if (+req.headers.get('content-length') > MAX) return null;
  const rd = req.body?.getReader(), d = new TextDecoder(); let s = '', n = 0;
  while (rd) {
    const { done, value } = await rd.read(); if (done) break;
    if ((n += value.byteLength) > MAX) { await rd.cancel().catch(() => {}); return null; }
    s += d.decode(value, { stream: true });
  }
  return s + d.decode();
}

async function api(req, u, c) {
  const name = u.pathname.slice(5), token = cookie(req, SESSION), as = req.headers.get('x-as') || null;
  if (req.method !== 'POST') return json(405, { error: 'method' });
  // 只收自己網站的頁面送來的請求
  if (req.headers.get('origin') !== u.origin || !/^application\/json\b/.test(req.headers.get('content-type') || '')) return json(403, { error: 'origin' });
  if (name === 'logout') {
    if (token) await c.run([{ text: 'select app.sign_out($1::text, $2::uuid)', params: [token, as] }]);
    return json(200, { data: true }, { 'Set-Cookie': setCookie(SESSION, '', 0) });
  }
  if (!Object.hasOwn(OPS, name)) return json(404, { error: 'not_found' });
  const raw = await text(req); if (raw === null) return json(413, { error: 'bad_input' });
  let body; try { body = JSON.parse(raw); } catch { /* 下面一起擋 */ }
  if (!body || typeof body !== 'object' || Array.isArray(body) || (as && !UUID.test(as))) return json(400, { error: 'bad_input' });
  const data = await act(c.run, name, body, { token, ip: c.ip, expect: as });
  return json(200, { data: name === 'me' && data ? { ...data, filled: cookie(req, FILLED) } : data });
}

/* 資料庫自己寫的錯誤代號可以給前端；其他錯誤可能帶出整列資料，一律不給 */
function failed(e) {
  const code = String(e.code || '');
  if (code === 'P0001') return json(e.message === 'rate_limited' ? 429 : 400, { error: e.message });
  if (code === '42501') return json(401, { error: 'signed_out' });
  if (/^(22|23)/.test(code)) return json(400, { error: 'bad_input' });
  console.error('api', code || e.name); return json(500, { error: 'server' });
}

export async function handle(req, c) {
  const u = new URL(req.url), p = u.pathname; c = { google: GOOGLE, ...c }; let res;
  if (p.startsWith('/api/')) { try { res = await api(req, u, c); } catch (e) { res = failed(e); } }
  else if (p === '/auth/login') res = await login(req, c);
  else if (p === '/auth/callback') res = await callback(req, c);
  else if (/^\/c\/[^/]+\/$/.test(p)) res = new Response(null, { status: 308, headers: { Location: p.slice(0, -1) + u.search } });
  else if (/^\/c\/[^/]+$/.test(p)) res = await cardPage(req, p.slice(3), slug => act(c.run, 'public_card', { p_slug: slug }, { ip: c.ip }));
  else return null;
  for (const [k, v] of Object.entries(SECURITY)) res.headers.set(k, v);
  return res;
}
