import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { env, newUser, save, site } from './helpers.mjs';
let br, web; const shots = fileURLToPath(new URL('./shots/', import.meta.url)); mkdirSync(shots, { recursive: true });
before(async () => { web = await site(); br = await chromium.launch(); });
after(async () => { await br?.close(); web?.close(); });
const key = `sb-${new URL(env.url).hostname.split('.')[0]}-auth-token`;
async function open(u, width, height = 740, extra = {}) {
  const cx = await br.newContext({ viewport: { width, height }, locale: 'zh-TW', ...extra });
  if (u) await cx.addInitScript(([k, s]) => { if (!sessionStorage.seeded) { localStorage.setItem(k, s); sessionStorage.seeded = 1; } }, [key, JSON.stringify(u.session)]);
  await cx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const p = await cx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|404/.test(m.text())) p.errs.push(m.text()); });
  return p;
}
const fits = async (p, name) => {
  const r = await p.evaluate(() => { const W = document.documentElement.clientWidth;
    const vis = e => { const b = e.getBoundingClientRect(); return b.width && b.height && getComputedStyle(e).visibility !== 'hidden' ? b : null; };
    return { sw: document.documentElement.scrollWidth, W,
      out: [...document.querySelectorAll('body *')].filter(e => { const b = vis(e); return b && (b.right > W + 1 || b.left < -1); }).map(e => e.tagName + '.' + e.className).slice(0, 5),
      thin: [...document.querySelectorAll('dd,p,button,label,h1')].filter(e => { const b = vis(e); return b && e.textContent.trim().length > 3 && b.width < 60 && b.height > 60; }).map(e => e.textContent.slice(0, 20)) }; });
  assert.ok(r.sw <= r.W, name + ' 橫向捲動 ' + r.sw); assert.deepEqual(r.out, [], name); assert.deepEqual(r.thin, [], name);
  await p.screenshot({ path: shots + name + '.png', fullPage: true });
};
const LONG = { name: '歐陽范姜雅文芷晴瑪格麗特', nameAlt: 'Margaret Alexandrina Ouyang-Fanjiang', title: '亞太區策略合作暨通路行銷資深副總經理', company: '晨光國際整合行銷設計顧問股份有限公司', dept: '企業永續發展與新創事業合作推廣處', mobile: '+886 912-345-678 / 0988-111-222', phone: '02-2345-6789 分機 12345', email: 'margaret.alexandrina.ouyang.fanjiang@very-long-company-name.example.com', website: 'https://www.very-long-company-name.example.com/teams/asia-pacific/margaret-ouyang', address: '臺北市信義區信義路五段七號八十九樓之三（近捷運台北101/世貿站四號出口）', line: 'margaret_ouyang_fanjiang_2026', social: 'Instagram @margaret.ouyang.official\nFacebook Margaret Ouyang', bio: '二十年通路經驗，專長是跨國品牌合作、展會規劃和零售陳列。\n歡迎聊聊新的合作。' };

for (const w of [320, 375, 1280]) test(`版面 ${w}`, async () => {
  const u = await newUser(); await save(u, LONG);
  try {
    let p = await open(null, w); await p.goto(web.base); await p.locator('#login').waitFor(); await fits(p, `home-${w}`); assert.deepEqual(p.errs, []);
    p = await open(u, w); await p.goto(web.base); await p.locator('#qr svg').waitFor(); await fits(p, `edit-${w}`);
    const qb = await p.locator('#qr').boundingBox(); assert.ok(qb.y + qb.height <= 740, '已有名片時一打開就看得到 QR code');
    await p.locator('#full').click(); await fits(p, `full-${w}`);
    const c = p.locator('#dlgFull [data-close]'); await c.scrollIntoViewIfNeeded(); assert.ok(await c.isVisible()); await c.click();
    await p.locator('#rotate').click(); await fits(p, `rotate-${w}`); await p.locator('#dlgRotate [data-close]').click();
    const href = await p.locator('#open').getAttribute('href'); assert.deepEqual(p.errs, []);
    p = await open(null, w); await p.goto(href); await fits(p, `card-${w}`);
    const b = await p.locator('.act .btn').boundingBox(); assert.ok(b.y + b.height <= 740, '存檔按鈕一打開就看得到'); assert.deepEqual(p.errs, []);
    p = await open(null, w, 740, { colorScheme: 'dark' }); await p.goto(href); await fits(p, `card-dark-${w}`);
  } finally { await u.drop(); }
});
test('第一次使用：帶入帳號資料、儲存、隱藏、換連結、登出', async () => {
  const u = await newUser({ full_name: '陳測試' });
  try {
    const p = await open(u, 375); await p.goto(web.base); await p.locator('#f-name').waitFor();
    assert.equal(await p.inputValue('#f-name'), '陳測試'); assert.equal(await p.inputValue('#f-email'), u.email); assert.ok(!(await p.locator('[data-h=email]').isChecked()), 'Email 預設不公開'); assert.ok(await p.locator('#acts').isHidden());
    await p.fill('#f-name', ''); await p.click('#save'); assert.match(await p.textContent('#saveState'), /請先填姓名/);
    await p.fill('#f-name', '陳測試'); await p.fill('#f-mobile', '0911222333'); await p.locator('[data-h=mobile]').uncheck();
    assert.ok(!(await p.textContent('#preview')).includes('0911222333'));
    await p.click('#save'); await p.getByText('已儲存').waitFor(); const old = await p.locator('#open').getAttribute('href');
    assert.ok(!(await (await fetch(old)).text()).includes('0911222333'));
    await p.fill('#f-title', '還沒存'); assert.match(await p.textContent('#qrNote'), /上次儲存/);
    await p.selectOption('#lang', 'en'); assert.equal(await p.inputValue('#f-title'), '還沒存'); assert.ok(!(await p.locator('[data-h=mobile]').isChecked())); await p.selectOption('#lang', 'zh-Hant');
    await p.click('#save'); await p.locator('#saveState', { hasText: '已儲存' }).waitFor();
    await p.click('#rotate'); await p.click('#rotYes'); await p.getByText('已換成新連結').waitFor();
    assert.notEqual(await p.locator('#open').getAttribute('href'), old); assert.equal((await fetch(old)).status, 404);
    await p.reload(); await p.locator('#qr svg').waitFor(); assert.equal(await p.inputValue('#f-title'), '還沒存');
    await p.click('#logout'); await p.locator('#login').waitFor(); for (const s of ['陳測試', '還沒存', u.email, '/c/']) assert.ok(!(await p.locator('body').innerHTML()).includes(s), '登出後不能留下 ' + s); assert.deepEqual(p.errs, []);
  } finally { await u.drop(); }
});
test('存檔失敗時保留輸入，可以再試', async () => {
  const u = await newUser();
  try {
    const p = await open(u, 375); await p.goto(web.base); await p.locator('#f-name').waitFor(); await p.fill('#f-name', '斷線');
    await p.route('**/rest/v1/**', r => r.abort()); await p.click('#save'); await p.getByText('沒有存成功').waitFor(); assert.equal(await p.inputValue('#f-name'), '斷線');
    await p.unroute('**/rest/v1/**'); await p.click('#save'); await p.getByText('已儲存').waitFor();
    assert.equal((await u.sb.from('my_cards').select('id')).data.length, 1);
  } finally { await u.drop(); }
});
test('登入被取消時有說明', async () => {
  const p = await open(null, 375); await p.goto(web.base + '/?error=access_denied&error_description=x'); await p.getByText('登入沒有完成').waitFor();
});
test('AC20 慢速 4G 下兩秒內看到姓名與存檔按鈕（五次中位數）', async () => {
  const u = await newUser(); const { data } = await save(u, LONG); const ms = [];
  try {
    for (let i = 0; i < 5; i++) { const p = await open(null, 375); const s = await p.context().newCDPSession(p);
      await s.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
      const t = Date.now(); await p.goto(web.base + '/c/' + data.slug, { waitUntil: 'commit' }); await p.locator('.card h1').waitFor(); await p.locator('.act .btn').waitFor(); ms.push(Date.now() - t); await p.context().close(); }
    ms.sort((a, b) => a - b); console.log('ms', ms); assert.ok(ms[2] < 2000);
  } finally { await u.drop(); }
});

test('兩個分頁：換連結會同步，內容衝突由使用者選', async () => {
  const u = await newUser(); await save(u, { name: '雙分頁', mobile: '0900111222' });
  try {
    const a = await open(u, 375); await a.goto(web.base); await a.locator('#qr svg').waitFor();
    const b = await a.context().newPage(); await b.goto(web.base); await b.locator('#qr svg').waitFor();
    const old = await b.locator('#open').getAttribute('href');
    await a.click('#rotate'); await a.click('#rotYes'); await b.waitForFunction(o => document.getElementById('open').href !== o, old);
    assert.equal(await b.locator('#open').getAttribute('href'), await a.locator('#open').getAttribute('href'));
    await b.fill('#f-title', 'B 的職稱');
    await a.locator('[data-h=mobile]').uncheck(); await a.click('#save'); await a.locator('#saveState', { hasText: '已儲存' }).waitFor();
    await b.click('#save'); await b.locator('#dlgConflict').waitFor(); assert.equal(await b.inputValue('#f-title'), 'B 的職稱');
    assert.ok(!(await (await fetch(await a.locator('#open').getAttribute('href'))).text()).includes('0900111222'));
    await b.setViewportSize({ width: 320, height: 480 }); await b.locator('#useMine').scrollIntoViewIfNeeded(); await fits(b, 'conflict-320');
    await b.click('#useNew'); assert.ok(!(await b.locator('[data-h=mobile]').isChecked())); assert.equal(await b.inputValue('#f-title'), '');
    await b.fill('#f-title', '再改'); await a.fill('#f-company', 'A 公司'); await a.click('#save'); await a.locator('#saveState', { hasText: '已儲存' }).waitFor();
    await b.click('#save'); await b.locator('#dlgConflict').waitFor(); await b.click('#useMine'); await b.locator('#saveState', { hasText: '已儲存' }).waitFor();
    assert.equal((await u.sb.from('my_cards').select('fields').single()).data.fields.title, '再改');
  } finally { await u.drop(); }
});
test('切換語言不動正在輸入的內容', async () => {
  const u = await newUser(); await save(u, { name: 'n' });
  try { const p = await open(u, 320); await p.goto(web.base); await p.locator('#f-bio').waitFor(); await p.fill('#f-bio', '第一行\n\n'); await p.selectOption('#lang', 'en');
    assert.equal(await p.inputValue('#f-bio'), '第一行\n\n'); assert.equal(await p.textContent('label[for=f-name]'), 'Name'); await fits(p, 'edit-en-320');
  } finally { await u.drop(); }
});
test('找不到名片頁、矮螢幕的全螢幕 QR code', async () => {
  for (const w of [320, 375]) { const p = await open(null, w); await p.goto(web.base + '/c/AAAAAAAAAAAAAAAA'); await fits(p, `miss-${w}`); }
  const u = await newUser(); await save(u, { name: '很長的姓名'.repeat(20) });
  try { const p = await open(u, 568, 320); await p.goto(web.base); await p.locator('#full').click(); const d = p.locator('#dlgFull');
    assert.ok(await d.evaluate(e => { e.scrollTop = 0; return document.getElementById('fullQr').getBoundingClientRect().top >= 0; }));
    assert.ok(await d.evaluate(e => { e.scrollTop = 1e6; return e.querySelector('[data-close]').getBoundingClientRect().bottom <= innerHeight; })); await p.screenshot({ path: shots + 'full-short.png' });
  } finally { await u.drop(); }
});
test('App 內建瀏覽器登入：LINE 轉外部瀏覽器，其他給說明', async () => {
  let p = await open(null, 375, 740, { userAgent: 'Mozilla/5.0 (iPhone) Safari Line/14.0' }); await p.goto(web.base); await p.click('#login'); await p.waitForURL(/openExternalBrowser=1/);
  p = await open(null, 375, 740, { userAgent: 'Mozilla/5.0 (iPhone) Instagram 300' }); await p.goto(web.base); await p.click('#login'); await p.getByText('用手機的瀏覽器打開').waitFor();
});
test('樣式不能依賴舊手機不支援的 light-dark()', async () => { assert.ok(!(await (await fetch(web.base + '/css/site.css')).text()).includes('light-dark(')); });

test('衝突時套用我改的欄位，不會把別處隱藏的電話又公開', async () => {
  const u = await newUser(); await save(u, { name: 'n', mobile: '0900111222', dept: '舊部門' });
  try {
    const a = await open(u, 375); await a.goto(web.base); await a.locator('#qr svg').waitFor();
    const b = await a.context().newPage(); await b.goto(web.base); await b.locator('#qr svg').waitFor();
    await b.fill('#f-title', 'B 的職稱');
    await a.locator('[data-h=mobile]').uncheck(); await a.fill('#f-dept', '新部門'); await a.click('#save'); await a.locator('#saveState', { hasText: '已儲存' }).waitFor();
    await b.click('#save'); await b.click('#useMine'); await b.locator('#saveState', { hasText: '已儲存' }).waitFor();
    const { data } = await u.sb.from('my_cards').select('fields,hidden').single();
    assert.deepEqual(data, { fields: { name: 'n', mobile: '0900111222', dept: '新部門', title: 'B 的職稱' }, hidden: ['mobile'] });
    // 存過檔、沒有新修改的分頁，要自動跟上別處的內容
    await a.waitForFunction(() => document.getElementById('f-title').value === 'B 的職稱');
  } finally { await u.drop(); }
});
test('視窗開著時別處換連結，關掉後要補上新連結', async () => {
  const u = await newUser(); const { data: c } = await save(u, { name: 'n' });
  try {
    const p = await open(u, 375); await p.goto(web.base); await p.locator('#qr svg').waitFor(); await p.click('#rotate');
    const { data: slug } = await u.sb.rpc('rotate_card_slug', { p_card: c.id });
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.click('#dlgRotate [data-close]');
    await p.waitForFunction(s => document.getElementById('open').href.endsWith(s), slug);
  } finally { await u.drop(); }
});
test('較舊的同步回應晚到時不採用', async () => {
  const u = await newUser(); const { data: c } = await save(u, { name: 'n' });
  try {
    const p = await open(u, 375); await p.goto(web.base); await p.locator('#qr svg').waitFor(); let n = 0;
    await p.route('**/rest/v1/my_cards*', async r => { const first = !n++; const res = await r.fetch(); if (first) await new Promise(f => setTimeout(f, 800)); await r.fulfill({ response: res }); });
    const ping = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await ping(); await p.waitForTimeout(300); const { data: slug } = await u.sb.rpc('rotate_card_slug', { p_card: c.id }); await ping();
    await p.waitForFunction(s => document.getElementById('open').href.endsWith(s), slug); await p.waitForTimeout(900);
    assert.ok((await p.locator('#open').getAttribute('href')).endsWith(slug));
  } finally { await u.drop(); }
});
