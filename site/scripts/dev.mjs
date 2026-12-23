/* 本機測試伺服器：跑和正式環境同一份 src/app.js。Google 登入用假的替代，只存在本機。 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { extname, join, normalize } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { handle } from '../src/app.js';
import { SECURITY } from '../src/headers.js';
import { runner, up } from './pg.mjs';
const pub = fileURLToPath(new URL('../public', import.meta.url)), dev = fileURLToPath(new URL('../dev', import.meta.url)); // dev：元件總覽，只有本機看得到，不會部署
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
/* 假 Google：同意畫面直接帶回授權碼。who 可由測試改成別人，tamper 可改壞回傳內容 */
export const fake = { who: { sub: 'dev-user', email: 'dev@example.test', name: '本機測試', email_verified: true }, tamper: x => x };
const codes = new Map(), enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
async function google(req, u) {
  if (u.pathname === '/_google/auth') {
    const q = u.searchParams, code = randomUUID(); codes.set(code, { nonce: q.get('nonce'), aud: q.get('client_id'), challenge: q.get('code_challenge'), uri: q.get('redirect_uri') });
    return Response.redirect(q.get('redirect_uri') + '?' + new URLSearchParams({ code, state: q.get('state') }), 302);
  }
  const f = new URLSearchParams(await req.text()), k = codes.get(f.get('code')); codes.delete(f.get('code'));
  const h = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(f.get('code_verifier') || ''))).toString('base64url');
  if (!k || h !== k.challenge || f.get('redirect_uri') !== k.uri || f.get('client_secret') !== 'dev-secret') return new Response('bad', { status: 400 });
  return Response.json({ id_token: 'x.' + enc(fake.tamper({ iss: 'https://accounts.google.com', aud: k.aud, exp: Date.now() / 1000 + 600, nonce: k.nonce, ...fake.who })) + '.x' });
}
export async function start(port = 3000) {
  await up(); const run = runner(); let base;
  const srv = createServer(async (req, res) => {
    let r;
    try {
      const u = new URL(req.url, base), q = new Request(u, { method: req.method, headers: req.headers, ...(!['GET', 'HEAD'].includes(req.method) && { body: Readable.toWeb(req), duplex: 'half' }) });
      r = u.pathname.startsWith('/_google/') ? await google(q, u)
        : await handle(q, { run, ip: req.socket.remoteAddress, clientId: 'dev-client', clientSecret: 'dev-secret', google: { auth: base + '/_google/auth', token: base + '/_google/token' } });
      if (!r) {
        const root = u.pathname.startsWith('/_dev/') ? dev : pub, f = normalize(join(root, u.pathname.replace(/^\/_dev\//, '/').replace(/\/$/, '/index.html')));
        const b = f.startsWith(root + '/') && await readFile(f).catch(() => null);
        r = new Response(b || 'Not found', { status: b ? 200 : 404, headers: { ...SECURITY, 'Content-Type': b ? MIME[extname(f)] || 'application/octet-stream' : 'text/plain' } });
      }
    } catch (e) { console.error(e); r = new Response('error', { status: 500 }); }
    const h = Object.fromEntries(r.headers), sc = r.headers.getSetCookie(); if (sc.length) h['set-cookie'] = sc;
    res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise(r => srv.listen(port, '127.0.0.1', r)); base = 'http://127.0.0.1:' + srv.address().port; srv.on('close', () => run.end());
  return srv;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const p = +process.env.PORT || 3000; await start(p); console.log('http://127.0.0.1:' + p); }
