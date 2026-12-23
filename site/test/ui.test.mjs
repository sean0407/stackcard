import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { newUser, save, sql } from './helpers.mjs';
import { fake } from '../scripts/dev.mjs';
import { browser, field, fits, front, LONG, open, saved, shots, signIn } from './page.mjs';
let web; before(async () => { web = await browser.start(); }); after(() => browser.stop());

for (const w of [320, 375, 1280]) test(`版面 ${w}`, async () => {
  const u = await newUser(); await save(u, LONG);
  try {
    let p = await open(null, w); await p.goto(web.base); await p.locator('#login').waitFor(); await fits(p, `home-${w}`); assert.deepEqual(p.errs, []);
    p = await open(u, w); await p.goto(web.base); await p.locator('#qr svg').waitFor(); await fits(p, `edit-${w}`);
    const qb = await p.locator('#qr').boundingBox(); assert.ok(qb.y + qb.height <= 740, '已有名片時一打開就看得到 QR code');
    await p.locator('#full').click(); await fits(p, `full-${w}`);
    const c = p.locator('#dlgFull [data-close]'); await c.scrollIntoViewIfNeeded(); assert.ok(await c.isVisible()); await c.click();
    await p.locator('#rotate').click(); await fits(p, `rotate-${w}`); await p.locator('#dlgRotate [data-close]').click();
    await front(p); await p.waitForTimeout(600); await fits(p, `front-${w}`); await p.click('#save'); await saved(p);
    const href = await p.locator('#open').getAttribute('href'); assert.deepEqual(p.errs, []);
    p = await open(null, w); await p.goto(href); await fits(p, `card-${w}`);
    const b = await p.locator('.act .btn').first().boundingBox(); assert.ok(b.y + b.height <= 740, '存檔按鈕一打開就看得到'); assert.deepEqual(p.errs, []);
    p = await open(null, w, 740, { colorScheme: 'dark' }); await p.goto(href); await fits(p, `card-dark-${w}`);
  } finally { await u.drop(); }
});
test('第一次使用：帶入帳號資料、儲存、隱藏、換連結、登出', async () => {
  const u = await newUser({ name: '陳測試' });
  try {
    const p = await open(u, 375); await p.goto(web.base); await p.locator('#f-name').waitFor();
    assert.equal(await p.inputValue('#f-name'), '陳測試'); assert.equal(await p.inputValue('#f-email'), u.email); assert.ok(!(await p.locator('[data-h=email]').isChecked()), 'Email 預設不公開'); assert.ok(await p.locator('#acts').isHidden());
    await p.fill('#f-name', ''); await p.click('#save'); assert.match(await p.textContent('#saveState'), /請先填姓名/); assert.equal(await p.evaluate(() => document.activeElement.id + document.activeElement.getAttribute('aria-invalid')), 'f-nametrue');
    await p.fill('#f-name', '陳測試'); await p.fill('#f-mobile', '0911222333'); await p.locator('[data-h=mobile]').uncheck();
    await p.click('#save'); await saved(p); await p.getByText('已儲存').waitFor(); const old = await p.locator('#open').getAttribute('href');
    assert.ok(!(await (await fetch(old)).text()).includes('0911222333'));
    await front(p); assert.match(await p.textContent('#save'), /翻面給人掃/); await p.fill('#f-title', '還沒存'); assert.match(await p.textContent('#save'), /儲存並翻面/); assert.ok(!(await (await fetch(old)).text()).includes('還沒存'), '沒按儲存前，對方看不到');
    await p.selectOption('#lang', 'en'); assert.equal(await p.inputValue('#f-title'), '還沒存'); assert.ok(!(await p.locator('[data-h=mobile]').isChecked())); await p.selectOption('#lang', 'zh-Hant');
    await p.click('#save'); await saved(p);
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
    await p.route('**/api/**', r => r.abort()); await p.click('#save'); await p.getByText('沒有存成功').waitFor(); assert.equal(await p.inputValue('#f-name'), '斷線');
    await p.unroute('**/api/**'); await p.click('#save'); await p.getByText('已儲存').waitFor();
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
      const t = Date.now(); await p.goto(web.base + '/c/' + data.slug, { waitUntil: 'commit' }); await p.locator('.card h1').waitFor(); await p.locator('.act .btn').first().waitFor(); ms.push(Date.now() - t); await p.context().close(); }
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
    await front(b); await b.fill('#f-title', 'B 的職稱');
    await front(a); await a.locator('[data-h=mobile]').uncheck(); await a.click('#save'); await saved(a);
    await b.click('#save'); await b.locator('#dlgConflict').waitFor(); assert.equal(await b.inputValue('#f-title'), 'B 的職稱');
    assert.ok(!(await (await fetch(await a.locator('#open').getAttribute('href'))).text()).includes('0900111222'));
    await b.setViewportSize({ width: 320, height: 480 }); await b.locator('#useMine').scrollIntoViewIfNeeded(); await fits(b, 'conflict-320');
    await b.click('#useNew'); assert.ok(!(await b.locator('[data-h=mobile]').isChecked())); assert.equal(await b.inputValue('#f-title'), '');
    await b.fill('#f-title', '再改'); await front(a); await a.fill('#f-company', 'A 公司'); await a.click('#save'); await saved(a);
    await b.click('#save'); await b.locator('#dlgConflict').waitFor(); await b.click('#useMine'); await saved(b);
    assert.equal((await u.sb.from('my_cards').select('fields').single()).data.fields.title, '再改');
  } finally { await u.drop(); }
});
test('切換語言不動正在輸入的內容', async () => {
  const u = await newUser(); await save(u, { name: 'n' });
  try { const p = await open(u, 320); await p.goto(web.base); await front(p); await field(p, 'bio', '第一行\n\n'); await p.selectOption('#lang', 'en');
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
  let p = await open(null, 375, 740, { userAgent: 'Mozilla/5.0 (iPhone) Safari Line/14.0' }); await p.goto(web.base); await p.waitForURL(/openExternalBrowser=1/); // 一打開就轉，免得填好的內容帶不過去
  p = await open(null, 375, 740, { userAgent: 'Mozilla/5.0 (iPhone) Instagram 300' }); await p.goto(web.base); await p.fill('#f-name', '訪客'); await p.click('#login'); await p.getByText('用手機的瀏覽器打開').waitFor();
});
test('樣式不能依賴舊手機不支援的 light-dark()', async () => { assert.ok(!(await (await fetch(web.base + '/css/site.css')).text()).includes('light-dark(')); });

test('衝突時套用我改的欄位，不會把別處隱藏的電話又公開', async () => {
  const u = await newUser(); await save(u, { name: 'n', mobile: '0900111222', dept: '舊部門' });
  try {
    const a = await open(u, 375); await a.goto(web.base); await a.locator('#qr svg').waitFor();
    const b = await a.context().newPage(); await b.goto(web.base); await b.locator('#qr svg').waitFor();
    await front(b); await b.fill('#f-title', 'B 的職稱');
    await front(a); await a.locator('[data-h=mobile]').uncheck(); await field(a, 'dept', '新部門'); await a.click('#save'); await saved(a);
    await b.click('#save'); await b.click('#useMine'); await saved(b);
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
    await p.route('**/api/my_card', async r => { const first = !n++; const res = await r.fetch(); if (first) await new Promise(f => setTimeout(f, 800)); await r.fulfill({ response: res }); });
    const ping = () => p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await ping(); await p.waitForTimeout(300); const { data: slug } = await u.sb.rpc('rotate_card_slug', { p_card: c.id }); await ping();
    await p.waitForFunction(s => document.getElementById('open').href.endsWith(s), slug); await p.waitForTimeout(900);
    assert.ok((await p.locator('#open').getAttribute('href')).endsWith(slug));
  } finally { await u.drop(); }
});

test('沒登入先填名片：登入後直接存好並翻到 QR code，暫存用完就刪', async () => {
  const sub = 'draft-' + randomUUID(); fake.who = { sub, email: 'draft@example.test', name: 'Google 名字', email_verified: true };
  try {
    const p = await open(null, 375); await p.goto(web.base); await p.click('#login'); assert.match(await p.textContent('#saveState'), /請先填姓名/); assert.ok(!p.reqs.some(x => x.includes('/auth/login')));
    await p.fill('#f-name', '先填的人'); assert.equal(await p.textContent('#seal'), '先', '印章要跟著姓名變'); await p.fill('#f-mobile', '0911222333'); await p.click('#login'); await saved(p);
    assert.ok(!p.reqs.some(x => decodeURIComponent(x).includes('先填的人')), '填的內容不放進網址'); assert.equal(await p.evaluate(() => sessionStorage.length), 0);
    const h = await (await fetch(await p.getAttribute('#open', 'href'))).text(); assert.ok(h.includes('先填的人') && h.includes('0911222333') && !h.includes('draft@example.test'), 'Google 的 Email 不公開'); assert.deepEqual(p.errs, []);
    // 已經有名片的人又填了一張：保留原本那張，不覆蓋
    const q = await open(null, 375); await q.goto(web.base); await q.fill('#f-name', '不該蓋掉'); await q.click('#login'); await saved(q); await q.getByText('你已經有名片了').waitFor();
    assert.equal(await q.inputValue('#f-name'), '先填的人'); assert.equal(await q.evaluate(() => sessionStorage.length), 0);
  } finally { sql(`delete from auth.users where google_sub = '${sub}'`); }
});
test('登入取消後，剛才填的內容還在；放太久、不是同一次登入都不用', async () => {
  const p = await open(null, 375); await p.route('**/auth/login*', r => r.fulfill({ status: 302, headers: { location: '/?error=access_denied' } }));
  await p.goto(web.base); await p.fill('#f-name', '取消的人'); await p.click('#login'); await p.getByText('登入沒有完成').waitFor(); assert.equal(await p.inputValue('#f-name'), '取消的人');
  const put = (at, url) => p.evaluate(at => sessionStorage.setItem('sc-draft', JSON.stringify({ id: '11111111-1111-4111-8111-111111111111', at, fields: { name: '別人' } })), at).then(() => p.goto(web.base + url));
  await put(Date.now() - 7e5, '/?error=x'); await p.getByText('登入沒有完成').waitFor(); assert.equal(await p.inputValue('#f-name'), '');
  await put(Date.now(), '/?lang=x'); assert.equal(await p.inputValue('#f-name'), ''); assert.equal(await p.evaluate(() => sessionStorage.getItem('sc-draft')), null);
});
test('按頁首「登入」：帶入剛填的內容，但不替他公開', async () => {
  const sub = 'hold-' + randomUUID(); fake.who = { sub, email: 'hold@example.test', name: 'Google 名字', email_verified: true };
  try {
    const p = await open(null, 375); await p.goto(web.base); await p.fill('#f-mobile', '0911222333'); await p.click('#signIn'); await p.locator('#save').waitFor();
    assert.equal(await p.inputValue('#f-mobile'), '0911222333'); assert.equal(await p.inputValue('#f-name'), 'Google 名字'); await p.waitForTimeout(300); assert.equal(sql(`select count(*) from public.my_cards c join auth.users u on u.id = c.owner where google_sub = '${sub}'`), '0');
  } finally { sql(`delete from auth.users where google_sub = '${sub}'`); }
});
test('審查：甲填到一半沒完成登入，乙在別的分頁登入，甲的內容不能出現在乙的帳號', async () => {
  const B = await newUser({ name: '乙' });
  try {
    for (const press of [true, false]) {
      const p = await open(null, 375); await p.route('**/auth/login*', r => r.fulfill({ status: 204 })); await p.goto(web.base); await p.waitForTimeout(200); await p.fill('#f-name', '甲的名字'); await p.fill('#f-mobile', '0911000222'); if (press) await p.click('#login');
      await signIn(p.context(), B); const q = await p.context().newPage(); await q.goto(web.base); await q.locator('#save').waitFor(); await p.locator('#save').waitFor(); await p.waitForTimeout(300);
      assert.equal(await p.inputValue('#f-name'), '乙'); assert.equal(await p.inputValue('#f-mobile'), ''); assert.equal((await B.sb.from('my_cards').select('id')).data.length, 0); await p.context().close(); }
  } finally { await B.drop(); }
});
test('審查：登入後名片讀不到就登出，先填的內容不留在首頁', async () => {
  const sub = 'gone-' + randomUUID(); fake.who = { sub, email: 'gone@example.test', name: 'G', email_verified: true };
  try {
    const p = await open(null, 375); await p.route('**/api/my_card', r => r.abort()); await p.goto(web.base); await p.fill('#f-name', '共用電腦'); await p.fill('#f-mobile', '0911000222'); await p.click('#login'); await p.locator('#retry').waitFor();
    await p.click('#logout'); await p.locator('#login').waitFor(); assert.equal(await p.inputValue('#f-name') + await p.inputValue('#f-mobile'), ''); assert.equal(await p.evaluate(() => sessionStorage.getItem('sc-draft')), null);
  } finally { sql(`delete from auth.users where google_sub = '${sub}'`); }
});
test('審查：按 Enter 只跳到下一格，不會公開', async () => {
  const u = await newUser(); await save(u, { name: 'n' });
  try {
    const p = await open(u, 375); await p.goto(web.base); await front(p); await p.fill('#f-title', '還沒要公開'); await p.press('#f-title', 'Enter'); assert.equal(await p.evaluate(() => document.activeElement.id), 'f-mobile');
    await p.press('#f-mobile', 'Enter'); assert.equal(await p.evaluate(() => document.activeElement.id), 'save'); assert.ok(!p.reqs.some(x => x.endsWith('/api/save_card'))); assert.equal(await p.inputValue('#f-title'), '還沒要公開');
  } finally { await u.drop(); }
});
test('審查：切換公開後長文字不能被切掉；桌機長名片捲得到底', async () => {
  const u = await newUser(); const { data: c } = await save(u, LONG);
  try {
    const p = await open(u, 320); await p.goto(web.base); await front(p); for (const k of ['email', 'company', 'website']) { await p.locator(`[data-h=${k}]`).uncheck(); assert.ok(await p.locator('#f-' + k).evaluate(e => e.scrollHeight <= e.clientHeight + 1), k); }
    for (let i = 0; i < 40; i++) sql(`insert into public.contacts (owner,status,fields) values ('${u.id}','kept','{"name":"客戶${i}"}')`);
    const q = await open(u, 1280, 720); await q.goto(web.base); await front(q); await q.locator('#keptList li').nth(30).waitFor(); await q.waitForTimeout(600); await q.evaluate(() => scrollTo(0, 700)); await q.waitForTimeout(100);
    assert.ok((await q.locator('#f-bio').boundingBox()).y < 640, '自我介紹要捲得到'); assert.ok(c.id);
  } finally { await u.drop(); }
});
test('對方用不了的電話、Email、網址不能存，並標出是哪一格', async () => {
  const u = await newUser(); await save(u, { name: 'n' });
  try {
    const p = await open(u, 375); await p.goto(web.base); await front(p);
    for (const [k, bad, good, msg] of [['mobile', '沒有號碼', '0912-345-678 / +886 2 2345 6789 分機 12', /電話/], ['email', 'abc@', 'a@example.test', /Email/], ['website', 'javascript:alert(1)', 'example.com', /網址/]]) {
      await field(p, k, bad); await p.click('#save'); await p.locator('#saveState', { hasText: msg }).waitFor(); assert.equal(await p.getAttribute('#f-' + k, 'aria-invalid'), 'true'); await p.fill('#f-' + k, good); assert.equal(await p.getAttribute('#f-' + k, 'aria-invalid'), null); }
    await p.click('#save'); await saved(p);
  } finally { await u.drop(); }
});
test('翻面：看不到的那一面不能用鍵盤選到；減少動態時照樣能翻', async () => {
  const u = await newUser(); await save(u, { name: 'n' });
  try {
    const m = await open(u, 375); await m.goto(web.base); await front(m); assert.equal(await m.evaluate(() => document.activeElement.id), 'front', '有動畫時鍵盤位置也要跟著翻'); assert.ok(await m.getAttribute('#front', 'aria-label') && await m.getAttribute('#back', 'aria-label')); await m.waitForTimeout(450); await m.click('#save'); assert.equal(await m.evaluate(() => document.activeElement.id), 'back');
    const p = await open(u, 375, 740, { reducedMotion: 'reduce' }); await p.goto(web.base); await saved(p); assert.ok(await p.locator('#front').evaluate(e => e.inert)); assert.ok(await p.locator('#f-name').isHidden());
    await front(p); assert.ok(await p.locator('#back').evaluate(e => e.inert)); assert.ok(await p.locator('#full').isHidden()); assert.equal(await p.evaluate(() => document.activeElement.id), 'front');
    await p.waitForTimeout(450); await p.dblclick('#save'); await p.waitForTimeout(100); assert.ok(await p.locator('#flip.on').count(), '快按兩下只翻一次');
  } finally { await u.drop(); }
});
test('元件總覽只在本機看得到，正式網站的檔案夾裡沒有', () => { assert.ok(!existsSync(new URL('../public/_dev', import.meta.url))); });
test('瀏覽器沒有登入記號但其實已登入：先打的字不會不見，也不會自動存檔', async () => {
  const u = await newUser({ name: '帳號名' });
  try {
    const p = await open(null, 375); await signIn(p.context(), u); let go; const wait = new Promise(r => { go = r; }); await p.route('**/api/me', async r => { await wait; await r.continue(); });
    await p.goto(web.base); await p.fill('#f-name', '先打的'); go(); await p.locator('#save').waitFor(); assert.equal(await p.inputValue('#f-name'), '先打的'); await p.waitForTimeout(200); assert.equal((await u.sb.from('my_cards').select('id')).data.length, 0);
  } finally { await u.drop(); }
});
test('審查：甲登入回來的瞬間，乙在別的分頁登入，甲的草稿不能存到乙的帳號', async () => {
  const sub = 'race-' + randomUUID(), B = await newUser({ name: '乙' }); fake.who = { sub, email: 'race@example.test', name: '甲', email_verified: true };
  try {
    const p = await open(null, 375); await p.goto(web.base); await p.waitForTimeout(200); let hit; const seen = new Promise(r => { hit = r; }); let go; const wait = new Promise(r => { go = r; });
    await p.fill('#f-name', '甲的名字'); await p.fill('#f-mobile', '0911000222'); await p.route('**/api/me', async r => { hit(); await wait; await r.abort().catch(() => {}); }); await p.click('#login'); await seen;
    // 乙走完整個登入流程，登入碼和編號一起換掉
    fake.who = { sub: sql(`select google_sub from auth.users where id = '${B.id}'`), email: B.email, name: '乙', email_verified: true }; const q = await p.context().newPage(); await q.goto(web.base + '/auth/login'); await q.locator('#save').waitFor();
    await p.unroute('**/api/me'); go(); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.locator('#save').waitFor(); await p.waitForTimeout(400);
    assert.equal(await p.inputValue('#f-name'), '乙'); assert.equal(await p.inputValue('#f-mobile'), ''); assert.equal((await B.sb.from('my_cards').select('id')).data.length, 0);
  } finally { await B.drop(); sql(`delete from auth.users where google_sub = '${sub}'`); }
});
test('審查：第一次確認身分失敗後換人登入，不帶入前一人的輸入', async () => {
  const B = await newUser({ name: '乙' });
  try {
    const p = await open(null, 375); await p.route('**/api/me', r => r.abort()); await p.goto(web.base); await p.waitForTimeout(200); await p.fill('#f-name', '甲的名字'); await p.fill('#f-mobile', '0911000222');
    await signIn(p.context(), B); await p.unroute('**/api/me'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.locator('#save').waitFor(); assert.equal(await p.inputValue('#f-name'), '乙'); assert.equal(await p.inputValue('#f-mobile'), '');
    const g = await open(null, 375); await g.goto(web.base); await g.waitForTimeout(200); await g.fill('#f-name', '甲的名字'); await signIn(g.context(), B); await g.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); await g.locator('#save').waitFor(); assert.equal(await g.inputValue('#f-name'), '乙', '按上一頁回來要重新確認');
  } finally { await B.drop(); }
});
test('審查：第一次確認還沒回來就換人、或上一頁回來時連不上，都不留前一人的輸入', async () => {
  const B = await newUser({ name: '乙' });
  try {
    const p = await open(null, 375); let n = 0; await p.route('**/api/me', async r => { if (!n++) { await new Promise(f => setTimeout(f, 1500)); return r.abort().catch(() => {}); } await r.continue(); });
    await p.goto(web.base); await p.fill('#f-name', '甲的名字'); await signIn(p.context(), B); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.locator('#save').waitFor(); assert.equal(await p.inputValue('#f-name'), '乙');
    const g = await open(null, 375); await g.goto(web.base); await g.waitForTimeout(200); await g.fill('#f-name', '甲的名字'); await g.route('**/api/me', r => r.abort()); await g.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await g.waitForFunction(() => document.getElementById('f-name')?.value === '' && getComputedStyle(document.body).visibility === 'visible'); assert.ok(await g.locator('#login').isVisible());
  } finally { await B.drop(); }
});
