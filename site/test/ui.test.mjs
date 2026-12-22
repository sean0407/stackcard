import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { env, newUser, site } from './helpers.mjs';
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
  const u = await newUser(); await u.sb.from('my_cards').insert({ fields: LONG });
  try {
    let p = await open(null, w); await p.goto(web.base); await p.locator('#login').waitFor(); await fits(p, `home-${w}`); assert.deepEqual(p.errs, []);
    p = await open(u, w); await p.goto(web.base); await p.locator('#qr svg').waitFor(); await fits(p, `edit-${w}`);
    const qb = await p.locator('#qr').boundingBox(); assert.ok(qb.y + qb.height <= 740, '已有名片時一打開就看得到 QR code');
    await p.locator('#full').click(); await p.screenshot({ path: shots + `full-${w}.png` });
    const c = p.locator('#dlgFull [data-close]'); await c.scrollIntoViewIfNeeded(); assert.ok(await c.isVisible()); await c.click();
    await p.locator('#rotate').click(); await p.screenshot({ path: shots + `rotate-${w}.png` }); await p.locator('#dlgRotate [data-close]').click();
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
    assert.equal(await p.inputValue('#f-name'), '陳測試'); assert.equal(await p.inputValue('#f-email'), u.email); assert.ok(await p.locator('#acts').isHidden());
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
    await p.click('#logout'); await p.locator('#login').waitFor(); assert.equal(await p.locator('#fields').innerHTML(), ''); assert.deepEqual(p.errs, []);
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
  const u = await newUser(); const { data } = await u.sb.from('my_cards').insert({ fields: LONG }).select().single(); const ms = [];
  try {
    for (let i = 0; i < 5; i++) { const p = await open(null, 375); const s = await p.context().newCDPSession(p);
      await s.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
      const t = Date.now(); await p.goto(web.base + '/c/' + data.slug, { waitUntil: 'commit' }); await p.locator('.card h1').waitFor(); await p.locator('.act .btn').waitFor(); ms.push(Date.now() - t); await p.context().close(); }
    ms.sort((a, b) => a - b); console.log('ms', ms); assert.ok(ms[2] < 2000);
  } finally { await u.drop(); }
});
