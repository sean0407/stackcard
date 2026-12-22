/* 本機測試伺服器：照 vercel.json 的標頭與網址規則跑同一份程式。 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import card from '../api/card.js';
import config from '../api/config.js';

const root = fileURLToPath(new URL('..', import.meta.url)), pub = join(root, 'public');
export function localEnv() {
  const s = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  return { url: s.API_URL, anon: s.PUBLISHABLE_KEY || s.ANON_KEY, admin: s.SECRET_KEY || s.SERVICE_ROLE_KEY };
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
export function start(port = 3000) {
  if (!process.env.SUPABASE_URL) { const e = localEnv(); process.env.SUPABASE_URL = e.url; process.env.SUPABASE_PUBLISHABLE_KEY = e.anon; }
  const heads = JSON.parse(readFileSync(join(root, 'vercel.json'))).headers[0].headers;
  const srv = createServer(async (req, res) => {
    for (const h of heads) res.setHeader(h.key, h.value.replace("connect-src 'self'", "connect-src 'self' " + process.env.SUPABASE_URL));
    const p = new URL(req.url, 'http://x').pathname;
    let m;
    if (p === '/config.js') return config(req, res);
    if ((m = /^\/c\/([A-Za-z0-9_-]+)\.vcf$/.exec(p))) { req.query = { slug: m[1], format: 'vcf' }; return card(req, res); }
    if ((m = /^\/c\/([^/]+)$/.exec(p))) { req.query = { slug: decodeURIComponent(m[1]) }; return card(req, res); }
    const f = normalize(join(pub, p === '/' ? 'index.html' : p));
    try { if (!f.startsWith(pub)) throw 0; const b = await readFile(f); res.setHeader('Content-Type', MIME[extname(f)] || 'application/octet-stream'); res.end(b); }
    catch { res.statusCode = 404; res.end('Not found'); }
  });
  return new Promise(r => srv.listen(port, '127.0.0.1', () => r(srv)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const p = +process.env.PORT || 3000; await start(p); console.log('http://127.0.0.1:' + p); }
