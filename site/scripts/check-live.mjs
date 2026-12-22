/* 測試站驗收：不需要登入、也不需要任何密鑰的部分。
   用法：node scripts/check-live.mjs <網站網址> <一張測試名片的碼> [不公開欄位的內容…]
   加 --write 會真的回傳一張測試名片並測次數限制，只對測試站使用。 */
import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
const write = process.argv.includes('--write'), [base, slug, ...secrets] = process.argv.slice(2).filter(x => x !== '--write');
if (!base || !slug) { console.error('缺少網址或名片碼'); process.exit(2); }
let bad = 0; const ok = (name, pass, more = '') => { console.log(pass ? '通過' : '失敗', name, more); if (!pass) bad++; };
const get = (p, o) => fetch(base + p, { redirect: 'manual', ...o });
const rpc = (fn, body = {}) => fetch(`${base}/api/${fn}`, { method: 'POST', headers: { origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => { const d = await r.json().catch(() => null); return { s: r.status, b: d?.data, e: d?.error }; });

const page = await get('/c/' + slug), html = await page.text(), vcf = await get(`/c/${slug}.vcf?openExternalBrowser=1`), card = await vcf.text(), pub = await rpc('public_card', { p_slug: slug }), raw = JSON.stringify(pub.b ?? null);
ok('名片頁打得開', page.status === 200); ok('AC3 聯絡人檔格式', vcf.status === 200 && /^text\/vcard/.test(vcf.headers.get('content-type')) && card.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:'));
ok('公開資料讀得到', pub.s === 200 && typeof pub.b?.name === 'string');
if (secrets.length) ok('AC12 不公開的內容沒有外露', page.status === 200 && vcf.status === 200 && !!pub.b?.name && secrets.every(s => ![html, card, raw].some(x => x.includes(s)))); else console.log('略過 AC12：沒有給不公開欄位的內容');
ok('AC14 不給搜尋引擎收錄、不留快取', /noindex/.test(page.headers.get('x-robots-tag')) && /no-store/.test(page.headers.get('cache-control')));
ok('安全標頭', ['content-security-policy', 'x-content-type-options', 'referrer-policy'].every(h => page.headers.get(h)));
ok('亂打的連結是 404', (await get('/c/AAAAAAAAAAAAAAAA')).status === 404);
for (const t of ['my_card', 'contacts', 'blocks']) { const r = await rpc(t, { status: 'kept', n: 1 }); ok('AC13 沒登入讀不到 ' + t, r.s === 401 && r.e === 'signed_out', String(r.s)); }
{ const r = await get('/auth/login'), l = r.headers.get('location') || ''; ok('登入會去 Google', l.startsWith('https://accounts.google.com/') && l.includes(encodeURIComponent(base + '/auth/callback'))); }
{ const r = await get('/'); ok('首頁與安全標頭', r.status === 200 && !!r.headers.get('content-security-policy')); }
for (const p of ['/src/app.js', '/wrangler.jsonc', '/_headers']) ok('內部檔案打不開 ' + p, (await get(p)).status === 404);

const br = await chromium.launch(), ms = [];
for (let i = 0; i < 5; i++) {
  const p = await br.newPage({ viewport: { width: 375, height: 740 } }), c = await p.context().newCDPSession(p);
  await c.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  const t = Date.now(); await p.goto(`${base}/c/${slug}`, { waitUntil: 'commit' }); await p.locator('.card h1').waitFor(); await p.locator('.act .btn').first().waitFor(); ms.push(Date.now() - t); await p.close();
}
await br.close(); ms.sort((a, b) => a - b); ok('AC20 4G 模擬中位數小於 2 秒', ms[2] < 2000, ms.join('、') + ' 毫秒');

if (write) {
  const k = randomUUID(), f = { name: '線上驗收', line: 'stackcard-check' };
  const twice = [await rpc('submit_reply', { p_slug: slug, p_fields: f, p_key: k }), await rpc('submit_reply', { p_slug: slug, p_fields: f, p_key: k })];
  ok('AC4 回傳成功（待確認應只有一筆「線上驗收」）', twice.every(r => r.b === 'ok'));
  let n = 0, stop = null; while (n < 25 && !stop) { const r = await rpc('submit_reply', { p_slug: slug, p_fields: { name: '次數測試' + n, line: 'x' }, p_key: randomUUID() }); if (r.b === 'ok') n++; else stop = r.e; }
  ok('AC14 大量回傳被擋下', stop === 'rate_limited' && n === 19, `第 ${n + 2} 次被擋`);
}
process.exit(bad ? 1 : 0);
