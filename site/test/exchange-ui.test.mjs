import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { anon, clearHits, newUser, save, sql } from './helpers.mjs';
import { browser, fits, front, LONG, open, signIn } from './page.mjs';
let web; before(async () => { web = await browser.start(); }); after(() => browser.stop()); beforeEach(clearHits);
const reply = (slug, fields) => anon.rpc('submit_reply', { p_slug: slug, p_fields: fields, p_key: randomUUID() }).then(r => assert.ifError(r.error));
const count = async (u, s) => (await u.sb.from('contacts').select('id').eq('status', s)).data.length;

test('AC4 沒註冊的人回傳名片，本人在待確認收下', async () => {
  const u = await newUser(); const c = (await save(u, { name: '王老闆' })).data;
  try {
    const p = await open(null, 375); await p.goto(`${web.base}/c/${c.slug}`); await p.click('#reply');
    assert.match(await p.locator('#rForm').textContent(), /王老闆.*用來認識和聯絡你.*不會公開/s);
    await p.click('#rSend'); assert.match(await p.textContent('#rErr'), /姓名/); await p.fill('[name=name]', '訪客小美'); await p.click('#rSend'); assert.match(await p.textContent('#rErr'), /至少填一種/);
    await p.fill('[name=email]', 'abc'); await p.click('#rSend'); assert.match(await p.textContent('#rErr'), /格式/); await p.fill('[name=email]', ''); await p.fill('[name=mobile]', '0922000111');
    await p.route('**/api/submit_reply', async r => { await r.fetch(); await r.abort(); }); await p.click('#rSend'); await p.getByText('沒有送出').waitFor(); assert.equal(await p.inputValue('[name=name]'), '訪客小美');
    await p.unroute('**/api/submit_reply'); await p.dblclick('#rSend'); await p.locator('#rT', { hasText: '名片送出了' }).waitFor(); assert.equal(await count(u, 'pending'), 1, '回應遺失後重送仍是一筆');
    assert.ok(!p.reqs.some(x => /\/api\/(me|mine)/.test(x)), '沒註冊的人不多一次往返');
    const a = await open(u, 375); await a.goto(web.base); await a.locator('#waitN', { hasText: '1' }).waitFor();
    await a.locator('#waitList .who').click(); await a.getByText('身分未經確認').waitFor(); await a.click('#cKeep'); await a.locator('#keptList', { hasText: '訪客小美' }).waitFor(); assert.ok(await a.locator('#waitSec').isHidden()); assert.equal(await a.getAttribute('#keptList .btn', 'href'), 'tel:0922000111'); await a.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await a.waitForTimeout(500); assert.ok(await a.evaluate(() => document.activeElement.matches('#keptList [data-open]')), '收下後、名單重讀後，鍵盤位置不能不見'); assert.equal(await count(u, 'kept'), 1);
    await a.reload(); await a.locator('#keptList', { hasText: '訪客小美' }).waitFor();
    await a.locator('#keptList .who').click(); assert.equal(await a.getAttribute('#cCall', 'href'), 'tel:0922000111'); const [d] = await Promise.all([a.waitForEvent('download'), a.click('#cVcf')]); assert.equal(d.suggestedFilename(), 'contact.vcf');
    await a.click('#dlgContact [data-close]'); await a.click('#logout'); await a.locator('#login').waitFor(); assert.ok(!(await a.locator('body').innerHTML()).includes('訪客小美'), '登出後不能留下名片匣內容'); assert.deepEqual(a.errs, []);
  } finally { await u.drop(); }
});
test('AC5 兩個帳號一次確認就互相交換，再按一次不會變兩筆', async () => {
  const A = await newUser(), B = await newUser(); const a = (await save(A, { name: '甲方' })).data; const b = (await save(B, { name: '乙方', mobile: '0933444555' }, ['mobile'])).data;
  try {
    const p = await open(B, 375); for (let i = 0; i < 2; i++) { await p.goto(`${web.base}/c/${a.slug}`); await p.click('#reply'); await p.locator('#rMine', { hasText: '乙方' }).waitFor(); assert.ok(!(await p.textContent('#rMine')).includes('0933')); await p.dblclick('#exYes'); await p.getByText('交換完成').waitFor(); }
    assert.equal(await count(A, 'kept'), 1); assert.equal(await count(B, 'kept'), 1); await p.click('#rBox'); await p.locator('#keptList', { hasText: '甲方' }).waitFor(); assert.ok(await p.locator('#keptList').isVisible());
    await p.goto(`${web.base}/c/${b.slug}`); await p.click('#reply'); await p.getByText('這是你自己的名片').waitFor(); assert.ok(await p.locator('#exYes').isHidden()); assert.deepEqual(p.errs, []);
  } finally { await A.drop(); await B.drop(); }
});
test('從名片頁去登入、做名片，存好後回到原本那張交換', async () => {
  const A = await newUser(), B = await newUser(); const a = (await save(A, { name: '甲方' })).data;
  try {
    const p = await open(B, 375); await p.goto(`${web.base}/c/${a.slug}`); await p.click('#reply'); await p.getByText('先做一張自己的名片').click();
    await p.getByText('會帶你回去交換').waitFor(); await p.fill('#f-name', '新人'); await p.click('#save'); await p.waitForURL(`**/c/${a.slug}`); await p.locator('#rMine', { hasText: '新人' }).waitFor(); await p.click('#exYes'); await p.getByText('交換完成').waitFor();
    await p.goto(web.base + '/?next=https://evil.example'); await p.locator('#qr svg').waitFor(); assert.ok(p.url().startsWith(web.base));
  } finally { await A.drop(); await B.drop(); }
});
test('AC14 封鎖、解除封鎖、檢舉、刪除', async () => {
  const u = await newUser(); const c = (await save(u, { name: '我' })).data; await reply(c.slug, { name: '騷擾者', line: 'bad' });
  try {
    const p = await open(u, 375); await p.goto(web.base + '/#box'); await p.locator('#waitList .who').click(); await p.click('#cReport'); await p.selectOption('#repForm select', 'spam'); await p.fill('#repForm textarea', '一直傳'); await p.click('#repForm .red'); await p.getByText('已收到檢舉').waitFor();
    await p.click('#cBlock'); await p.click('#askYes'); await p.locator('#blockSum', { hasText: '1' }).waitFor(); await reply(c.slug, { name: '騷擾者二', line: 'BAD' }); assert.equal(await count(u, 'pending'), 0);
    await p.click('#blockSum'); await p.click('[data-un]'); await p.locator('#blockSec').waitFor({ state: 'hidden' }); await reply(c.slug, { name: '騷擾者三', line: 'bad' }); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.locator('#waitList .who').click(); await p.click('#cDel'); await p.click('#askYes'); await p.getByText('已刪除').waitFor(); assert.equal(await count(u, 'pending'), 0);
    const g = await open(null, 375); await g.goto(`${web.base}/c/${c.slug}`); await g.click('#report'); await g.click('#repSend'); await g.locator('#repDone').waitFor(); assert.deepEqual([...p.errs, ...g.errs], []);
  } finally { await u.drop(); }
});
test('LINE 內建瀏覽器：去登入時改用外部瀏覽器，並記得原本的名片', async () => {
  const u = await newUser(); const c = (await save(u, { name: 'n' })).data;
  try { const h = await (await fetch(`${web.base}/c/${c.slug}`, { headers: { 'user-agent': 'x Line/14.0' } })).text(); assert.ok(h.includes(`/?next=${c.slug}&amp;openExternalBrowser=1`)); } finally { await u.drop(); }
});
for (const w of [320, 375, 1280]) test(`版面：回傳與名片匣 ${w}`, async () => {
  const u = await newUser(), v = await newUser(); const c = (await save(u, LONG)).data; await save(v, LONG); const S = Object.fromEntries(['name', 'title', 'company', 'mobile', 'email', 'line'].map(k => [k, LONG[k]]));
  try {
    for (let i = 0; i < 14; i++) await reply(c.slug, i % 3 ? { name: '訪客' + i, mobile: '0911000' + (100 + i), company: '小公司' } : { ...S, name: S.name + i }); assert.ifError((await v.sb.rpc('exchange_cards', { p_owner: v.id, p_slug: c.slug })).error); const ids = (await u.sb.from('contacts').select('id').eq('status', 'pending').limit(9)).data.map(x => x.id); await u.sb.from('contacts').update({ status: 'kept' }).in('id', ids);
    const end = async (p, sel) => { const e = p.locator(sel); await e.scrollIntoViewIfNeeded(); const b = await e.boundingBox(); assert.ok(b.y >= 0 && b.y + b.height <= p.viewportSize().height + 1, sel + ' 要捲得到'); };
    let p = await open(null, w); await p.goto(`${web.base}/c/${c.slug}`); await fits(p, `t2-card-${w}`); await p.click('#reply'); await fits(p, `t2-reply-${w}`); await end(p, '#dlgReply [data-close]'); await fits(p, `t2-reply-end-${w}`); await p.click('#dlgReply [data-close]'); await p.click('#report'); await fits(p, `t2-report-${w}`); assert.deepEqual(p.errs, []);
    p = await open(v, w); await p.goto(`${web.base}/c/${c.slug}`); await p.click('#reply'); await p.locator('#rMine .card').waitFor(); await end(p, '#exYes'); await fits(p, `t2-exchange-${w}`);
    p = await open(u, w); await p.goto(web.base + '/#box'); await p.locator('#keptList li').first().waitFor(); await fits(p, `t2-box-${w}`); await p.locator('#keptList .who').first().click(); await fits(p, `t2-contact-${w}`); await end(p, '#dlgContact > [data-close]'); await fits(p, `t2-contact-end-${w}`); await p.click('#cBlock'); await fits(p, `t2-block-${w}`); assert.deepEqual(p.errs, []);
    if (w === 320) { p = await open(u, w, 740, { locale: 'en-US', colorScheme: 'dark' }); await p.goto(web.base + '/#box'); await p.locator('#keptList li').first().waitFor(); await fits(p, 't2-box-en-dark-320'); await p.goto(`${web.base}/c/${c.slug}`); await fits(p, 't2-card-en-dark-320'); }
  } finally { await u.drop(); await v.drop(); }
});

test('審查：翻過很多頁後，新交換的名片仍會出現', async () => {
  const u = await newUser();
  try {
    sql(`insert into public.contacts (owner,status,fields,created_at) select '${u.id}','kept',jsonb_build_object('name','舊'||i),now()-interval '1 day'-i*interval '1 minute' from generate_series(1,130) i`);
    const p = await open(u, 375); await p.goto(web.base + '/#box'); await p.click('#more'); await p.locator('#keptList', { hasText: '舊130' }).waitFor(); assert.ok(await p.locator('#more').isHidden());
    sql(`insert into public.contacts (owner,status,fields) values ('${u.id}','kept','{"name":"剛交換的"}')`); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.locator('#keptList', { hasText: '剛交換的' }).waitFor(); assert.ok((await p.textContent('#keptList')).includes('舊129')); assert.ok(await p.locator('#more').isVisible());
  } finally { await u.drop(); }
});
test('審查：打開後在別的分頁換帳號，不會用新帳號送出舊畫面的交換', async () => {
  const A = await newUser(), B = await newUser(), C = await newUser(); await save(A, { name: '帳號甲' }); await save(B, { name: '帳號乙' }); const c = (await save(C, { name: '對象' })).data;
  try {
    const p = await open(A, 375); await p.goto(`${web.base}/c/${c.slug}`); await p.click('#reply'); await p.locator('#rMine', { hasText: '帳號甲' }).waitFor();
    await signIn(p.context(), B); await p.click('#exYes'); await p.getByText('請重新整理這一頁').waitFor(); assert.equal(await count(C, 'kept'), 0);
  } finally { await A.drop(); await B.drop(); await C.drop(); }
});
test('主站：別的分頁換帳號或登出後，切回來要換成新的人，不留舊資料', async () => {
  const A = await newUser(), B = await newUser(); await save(A, { name: '帳號甲' }); await save(B, { name: '帳號乙' });
  try {
    const p = await open(A, 375); await p.goto(web.base); await p.locator('#qr svg').waitFor(); await signIn(p.context(), B);
    await front(p); await p.fill('#f-title', '甲的職稱'); await p.click('#save'); await p.waitForFunction(() => document.getElementById('f-name')?.value === '帳號乙'); // 存檔被拒絕，畫面換成乙
    assert.deepEqual((await B.sb.from('my_cards').select('fields').single()).data.fields, { name: '帳號乙' });
    const q = await p.context().newPage(); await q.goto(web.base); await q.locator('#qr svg').waitFor(); await q.click('#logout'); await p.locator('#login').waitFor(); assert.ok(!(await p.locator('body').innerHTML()).includes('帳號乙'));
  } finally { await A.drop(); await B.drop(); }
});
test('審查：名片頁在別的分頁登出或換人後，前一個人的名片立刻消失', async () => {
  const A = await newUser(), B = await newUser(), C = await newUser(); await save(A, { name: '帳號甲', mobile: '0911222333' }, ['mobile']); await save(B, { name: '帳號乙' }); const c = (await save(C, { name: '對象' })).data;
  try {
    const p = await open(A, 375); const seen = []; p.on('response', async r => { if (r.url().endsWith('/api/mine')) seen.push(await r.text()); });
    await p.goto(`${web.base}/c/${c.slug}`); await p.click('#reply'); await p.locator('#rMine', { hasText: '帳號甲' }).waitFor(); assert.ok(seen.length && !seen.join().includes('0911222333'), '不公開的欄位不送到名片頁');
    await signIn(p.context(), B); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForFunction(() => !document.body.innerHTML.includes('帳號甲'));
    await p.click('#reply'); await p.locator('#rMine', { hasText: '帳號乙' }).waitFor();
    const q = await p.context().newPage(); await q.goto(web.base); await q.locator('#qr svg').waitFor(); await q.click('#logout'); await q.locator('#login').waitFor();
    await p.waitForFunction(() => !document.body.innerHTML.includes('帳號乙')); await p.click('#reply'); await p.locator('#rForm').waitFor();
  } finally { await A.drop(); await B.drop(); await C.drop(); }
});
test('審查：別處登出或換人後，就算連不上伺服器也不留私人資料；單純斷線不清掉輸入', async () => {
  const A = await newUser(), B = await newUser(); const a = (await save(A, { name: '帳號甲' })).data; await save(B, { name: '帳號乙' });
  const gone = p => p.waitForFunction(() => !document.body.innerHTML.includes('帳號甲') && !document.getElementById('retry').hidden && getComputedStyle(document.body).visibility === 'visible');
  try {
    let p = await open(A, 375); await p.goto(web.base); await p.locator('#qr svg').waitFor(); await front(p); await p.fill('#f-title', '打到一半');
    await p.route('**/api/me', r => r.abort()); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(300); assert.equal(await p.inputValue('#f-title'), '打到一半');
    const q = await p.context().newPage(); await q.goto(web.base); await q.locator('#qr svg').waitFor(); assert.equal(await p.inputValue('#f-title'), '打到一半', '同一個人在別的分頁打開不影響');
    await signIn(p.context(), B); await p.click('#save'); await gone(p);
    p = await open(A, 375); await p.goto(web.base); await p.locator('#qr svg').waitFor(); await p.route('**/api/me', r => r.abort());
    const o = await p.context().newPage(); await o.goto(web.base); await o.locator('#qr svg').waitFor(); await o.click('#logout'); await p.waitForFunction(() => !document.body.innerHTML.includes('帳號甲') && document.getElementById('login').checkVisibility({ visibilityProperty: true })); assert.ok(a.id); // 確定登出了就直接回首頁
  } finally { await A.drop(); await B.drop(); }
});
test('審查：畫面還是甲、瀏覽器已換成乙時按登出，不會把乙登出', async () => {
  const A = await newUser(), B = await newUser(); await save(A, { name: '帳號甲' }); await save(B, { name: '帳號乙' });
  try {
    const p = await open(A, 375); await p.goto(web.base); await p.locator('#qr svg').waitFor(); await signIn(p.context(), B); await p.click('#logout');
    await p.waitForFunction(() => document.getElementById('f-name')?.value === '帳號乙'); assert.equal(sql(`select count(*) from auth.sessions where user_id = '${B.id}'`), '1');
  } finally { await A.drop(); await B.drop(); }
});

test('複審：超過 500 張、同一時間建立的名片，翻頁與重讀都不重複不漏', async () => {
  const u = await newUser();
  try {
    sql(`insert into public.contacts (owner,status,fields) select '${u.id}','kept',jsonb_build_object('name','同時'||i) from generate_series(1,730) i`);
    const p = await open(u, 375); await p.goto(web.base + '/#box'); const n = k => p.waitForFunction(k => document.querySelectorAll('#keptList li').length === k, k);
    for (let k = 100; k < 730; k += 100) { await n(k); await p.click('#more'); } await n(730); assert.ok(await p.locator('#more').isHidden());
    sql(`insert into public.contacts (owner,status,fields,created_at) values ('${u.id}','kept','{"name":"新的"}',now()+interval '1 second')`); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.locator('#keptList', { hasText: '新的' }).waitFor();
    assert.equal(await p.evaluate(() => new Set([...document.querySelectorAll('#keptList [data-open]')].map(e => e.dataset.open)).size), 730); assert.ok(await p.locator('#more').isVisible());
  } finally { await u.drop(); }
});

test('名片匣搜尋：姓名、公司、電話都找得到，包含還沒讀進畫面的；登出後清空', async () => {
  const u = await newUser(); await save(u, { name: 'n' });
  try {
    sql(`insert into public.contacts (owner,status,fields,created_at) select '${u.id}','kept',jsonb_build_object('name','客戶'||i,'company','Company '||i,'mobile','0911-'||lpad(i::text,3,'0')||'-000'),now()-i*interval '1 minute' from generate_series(1,230) i`);
    const p = await open(u, 375); await p.goto(web.base); const only = s => p.waitForFunction(s => { const l = [...document.querySelectorAll('#keptList li')]; return l.length === 1 && l[0].textContent.includes(s); }, s);
    await p.locator('#keptList li').nth(99).waitFor(); await p.fill('#find', '客戶229'); await only('客戶229'); await p.fill('#find', 'ＣＯＭＰＡＮＹ 228'); await only('客戶228'); await p.fill('#find', '0911227'); await only('客戶227');
    await p.fill('#find', '<b>沒有'); await p.getByText('找不到「<b>沒有」').waitFor(); await p.fill('#find', ''); await p.waitForFunction(() => document.querySelectorAll('#keptList li').length === 230);
    await p.fill('#find', '客戶1'); await p.click('#logout'); await p.locator('#login').waitFor(); assert.equal(await p.evaluate(() => document.getElementById('find').value + document.getElementById('keptList').innerHTML + document.getElementById('cCall').outerHTML.includes('tel:')), 'false'); assert.deepEqual(p.errs, []);
  } finally { await u.drop(); }
});
test('貼連結時的預覽只用公開的欄位；送出後重開是一張新的空白名片', async () => {
  const u = await newUser(); const c = (await save(u, { name: '王"老闆', title: '祕密職稱', company: '公開公司', mobile: '0911999888' }, ['title', 'mobile'])).data;
  try {
    const h = await (await fetch(`${web.base}/c/${c.slug}`)).text(), head = h.split('<body')[0]; assert.match(head, /og:title" content="[^"]*王&quot;老闆/); assert.match(head, /og:description" content="公開公司"/); assert.match(head, /noindex/); assert.ok(!h.includes('祕密職稱') && !h.includes('0911999888'));
    assert.equal((await fetch(web.base + '/og.png')).headers.get('content-type'), 'image/png');
    const p = await open(null, 375); await p.goto(`${web.base}/c/${c.slug}`); await p.click('#reply'); await p.fill('[name=name]', '小美'); await p.fill('[name=line]', 'mei'); await p.click('#rSend'); await p.locator('#rDone').waitFor(); await p.click('#dlgReply [data-close]');
    await p.click('#reply'); assert.ok(await p.locator('#rDone').isHidden()); assert.equal(await p.inputValue('[name=name]'), ''); assert.match(await p.textContent('#rT'), /把你的名片給/); assert.deepEqual(p.errs, []);
  } finally { await u.drop(); }
});
test('審查：搜尋還沒讀完不說找不到，讀到一半斷線要能重試；電話只比對電話', async () => {
  const u = await newUser(); await save(u, { name: 'n' });
  try {
    sql(`insert into public.contacts (owner,status,fields,created_at) select '${u.id}','kept',jsonb_build_object('name','客戶'||i,'mobile','0911-222-333','phone','02-1234-5678'),now()-i*interval '1 minute' from generate_series(1,150) i`);
    const p = await open(u, 375); await p.goto(web.base); await p.locator('#keptList li').nth(99).waitFor(); await p.waitForTimeout(200); let go; const wait = new Promise(r => { go = r; }); await p.route('**/api/contacts', async r => { await wait; await r.abort(); });
    await p.fill('#find', '客戶150'); await p.waitForTimeout(100); assert.ok(!(await p.textContent('#keptNone')).includes('找不到')); go(); await p.getByText('讀不到名片匣').waitFor();
    await p.unroute('**/api/contacts'); await p.locator('#more', { hasText: '重試' }).click(); await p.waitForFunction(() => document.querySelectorAll('#keptList li').length === 1);
    await p.fill('#find', '33302'); await p.getByText('找不到「33302」').waitFor(); await p.fill('#find', '333 02'); await p.getByText('找不到「333 02」').waitFor(); await p.fill('#find', '0911 222'); await p.waitForFunction(() => document.querySelectorAll('#keptList li').length === 150); await p.fill('#find', '222333'); await p.waitForFunction(() => document.querySelectorAll('#keptList li').length === 150);
    // 讀到一半斷線後，名單變少到一頁內：重讀成功就不能還說讀取失敗
    const g = await open(u, 375); await g.goto(web.base); await g.locator('#keptList li').nth(99).waitFor(); await g.waitForTimeout(200); await g.route('**/api/contacts', r => r.abort()); await g.fill('#find', '沒有的人'); await g.getByText('讀不到名片匣').waitFor();
    sql(`delete from public.contacts where owner = '${u.id}' and fields->>'name' > '客戶2'`); await g.unroute('**/api/contacts'); await g.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await g.getByText('找不到「沒有的人」').waitFor();
  } finally { await u.drop(); }
});
test('審查：回傳表單在換人後，姓名印章也要清掉', async () => {
  const A = await newUser(), C = await newUser(); const c = (await save(C, { name: '對象' })).data;
  try {
    const p = await open(A, 375); await p.goto(`${web.base}/c/${c.slug}`); await p.click('#reply'); await p.fill('[name=name]', '歐陽'); assert.equal(await p.textContent('#rSeal'), '歐');
    await p.context().clearCookies(); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForFunction(() => !document.getElementById('rSeal').textContent && !document.querySelector('[name=name]').value);
  } finally { await A.drop(); await C.drop(); }
});
