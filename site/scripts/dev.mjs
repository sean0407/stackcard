/* 本機測試伺服器：照 vercel.json 的標頭與網址規則跑同一份程式。 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { match } from 'path-to-regexp'; // 和 Vercel 解讀 rewrites 用的同一個套件
import card from '../api/card.js';
import config from '../api/config.js';

const root = fileURLToPath(new URL('..', import.meta.url)), pub = join(root, 'public');
export function localEnv() {
  const s = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  return { db: s.DB_URL, url: s.API_URL, anon: s.PUBLISHABLE_KEY || s.ANON_KEY, admin: s.SECRET_KEY || s.SERVICE_ROLE_KEY };
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
export function start(port = 3000) {
  if (!process.env.SUPABASE_URL) { const e = localEnv(); process.env.SUPABASE_URL = e.url; process.env.SUPABASE_PUBLISHABLE_KEY = e.anon; }
  const conf = JSON.parse(readFileSync(join(root, 'vercel.json'))), heads = conf.headers[0].headers;
  const routes = conf.rewrites.map(r => ({ m: match(r.source), to: r.destination })), api = { '/api/card': card, '/api/config': config };
  const srv = createServer(async (req, res) => {
    for (const h of heads) res.setHeader(h.key, h.value.replace("connect-src 'self'", "connect-src 'self' " + process.env.SUPABASE_URL));
    const u = new URL(req.url, 'http://x'), p = u.pathname;
    for (const r of routes) {
      const hit = r.m(p); if (!hit) continue;
      const [path, qs = ''] = r.to.split('?'), q = Object.fromEntries(u.searchParams);
      for (const [k, v] of new URLSearchParams(qs)) q[k] = v.startsWith(':') ? hit.params[v.slice(1)] : v;
      req.query = q; return api[path](req, res);
    }
    const f = normalize(join(pub, p === '/' ? 'index.html' : p));
    try { if (!f.startsWith(pub)) throw 0; const b = await readFile(f); res.setHeader('Content-Type', MIME[extname(f)] || 'application/octet-stream'); res.end(b); }
    catch { res.statusCode = 404; res.end('Not found'); }
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r(srv)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const p = +process.env.PORT || 3000; await start(p); console.log('http://127.0.0.1:' + p); }
