/* 測試站驗收：不需要登入、也不需要任何密鑰的部分。
   用法：node scripts/check-live.mjs <網站網址> <一張測試名片的碼> [不公開欄位的內容…]
   加 --write 會真的回傳一張測試名片並測次數限制，只對測試站使用。 */
import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
const write = process.argv.includes('--write'), [base, slug, ...secrets] = process.argv.slice(2).filter(x => x !== '--write');
if (!base || !slug) { console.error('缺少網址或名片碼'); process.exit(2); }
let bad = 0; const ok = (name, pass, more = '') => { console.log(pass ? '通過' : '失敗', name, more); if (!pass) bad++; };
const get = (p, o) => fetch(base + p, { redirect: 'manual', ...o });
const cfg = JSON.parse((await (await get('/config.js')).text()).match(/=(\{.*\});/)[1]);
const rpc = (fn, body) => fetch(`${cfg.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => ({ s: r.status, b: await r.json().catch(() => null) }));

const page = await get('/c/' + slug), html = await page.text(), vcf = await get(`/c/${slug}.vcf?openExternalBrowser=1`), card = await vcf.text(), raw = JSON.stringify((await rpc('public_card', { p_slug: slug })).b);
ok('名片頁打得開', page.status === 200); ok('AC3 聯絡人檔格式', vcf.status === 200 && /^text\/vcard/.test(vcf.headers.get('content-type')) && card.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\nFN:'));
if (secrets.length) ok('AC12 不公開的內容沒有外露', secrets.every(s => ![html, card, raw].some(x => x.includes(s)))); else console.log('略過 AC12：沒有給不公開欄位的內容');
ok('AC14 不給搜尋引擎收錄、不留快取', /noindex/.test(page.headers.get('x-robots-tag')) && /no-store/.test(page.headers.get('cache-control')));
ok('安全標頭', ['content-security-policy', 'x-content-type-options', 'referrer-policy'].every(h => page.headers.get(h)));
ok('亂打的連結是 404', (await get('/c/AAAAAAAAAAAAAAAA')).status === 404);
for (const t of ['my_cards?select=id', 'contacts?select=id', 'blocks?select=id']) { const r = await fetch(`${cfg.url}/rest/v1/${t}`, { headers: { apikey: cfg.key } }); ok('AC13 沒登入讀不到 ' + t.split('?')[0], r.status === 401 || r.status === 403, String(r.status)); }
{ const r = await fetch(`${cfg.url}/auth/v1/settings`, { headers: { apikey: cfg.key } }), s = await r.json(); ok('只開 Google 登入', s.external?.google === true && s.external?.email === false && !s.external?.anonymous_users); }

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
  let n = 0, stop = null; while (n < 25 && !stop) { const r = await rpc('submit_reply', { p_slug: slug, p_fields: { name: '次數測試' + n, line: 'x' }, p_key: randomUUID() }); if (r.b === 'ok') n++; else stop = r.b?.message; }
  ok('AC14 大量回傳被擋下', stop === 'rate_limited' && n === 19, `第 ${n + 2} 次被擋`);
}
process.exit(bad ? 1 : 0);
