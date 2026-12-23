import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { admin, anon, newUser, save, site } from './helpers.mjs';
let A, B, web, card;
const F = { name: '王小明', title: '業務', company: '測試公司', mobile: '0912-345-678 / 0988 111 222', email: 'ming@example.com', address: '台北市祕密路 1 號', website: 'example.com' };
before(async () => {
  A = await newUser(); B = await newUser(); web = await site();
  const r = await save(A, F, ['mobile', 'address']);
  assert.ifError(r.error); card = r.data;
});
after(async () => { web?.close(); await A?.drop(); await B?.drop(); });
const get = (p, h = {}) => fetch(web.base + p, { headers: { 'accept-language': 'zh-TW', ...h } });

test('AC13 別人與沒登入的人都不能讀、改、刪、換連結', async () => {
  assert.deepEqual((await B.sb.from('my_cards').select('*')).data, []);
  assert.deepEqual((await B.sb.from('my_cards').delete().eq('id', card.id).select()).data, []);
  assert.equal((await B.sb.rpc('rotate_card_slug', { p_card: card.id })).data, null);
  assert.equal((await save(B, { name: 'x' }, [], card)).error?.message, 'card_conflict');
  for (const q of [anon.from('my_cards').select('*'), anon.from('my_cards').insert({ fields: F }), anon.from('my_cards').update({ fields: F }).eq('id', card.id), anon.from('my_cards').delete().eq('id', card.id), anon.rpc('rotate_card_slug', { p_card: card.id }), save({ sb: anon, id: A.id }, F)])
    assert.equal((await q).error?.code, '42501');
  const mine = (await A.sb.from('my_cards').select('*')).data;
  assert.equal(mine.length, 1); assert.equal(mine[0].slug, card.slug); assert.deepEqual(mine[0].fields, F);
});
test('AC13 不能繞過 save_card 直接寫資料表', async () => {
  for (const x of [{ fields: F }, { owner: A.id, fields: F }, { slug: 'aaaaaaaaaaaaaaaa', fields: F }, { version: 9, fields: F }]) {
    assert.equal((await B.sb.from('my_cards').insert(x)).error?.code, '42501');
    assert.equal((await A.sb.from('my_cards').update(x).eq('id', card.id)).error?.code, '42501');
  }
});
test('儲存途中換了帳號：不會把 A 的內容寫進 B', async () => {
  const r = await B.sb.rpc('save_card', { p_owner: A.id, p_card: null, p_version: null, p_fields: F, p_hidden: [] });
  assert.equal(r.error?.message, 'account_changed'); assert.equal((await B.sb.from('my_cards').select('id')).data.length, 0);
});
test('AC12 舊分頁存檔不能把已隱藏的欄位又公開', async () => {
  const C = await newUser();
  try {
    const { data: v1 } = await save(C, { name: 'n', mobile: '0900111222' });
    const { data: v2 } = await save(C, v1.fields, ['mobile'], v1); assert.equal(v2.version, 2);
    assert.equal((await save(C, { ...v1.fields, title: '新職稱' }, [], v1)).error?.message, 'card_conflict');
    assert.deepEqual((await anon.rpc('public_card', { p_slug: v1.slug })).data, { name: 'n' });
    await C.sb.rpc('rotate_card_slug', { p_card: v1.id }); // 換連結不算內容修改，不該害人存不了
    assert.ifError((await save(C, v2.fields, ['mobile'], v2)).error);
  } finally { await C.drop(); }
});
test('兩個分頁同時第一次儲存，只會有一張名片', async () => {
  const C = await newUser();
  try { const rs = await Promise.all(Array.from({ length: 6 }, () => save(C, { name: 'n' })));
    assert.equal(rs.filter(r => !r.error).length, 1); assert.ok(rs.filter(r => r.error).every(r => r.error.message === 'card_conflict')); assert.equal((await C.sb.from('my_cards').select('id')).data.length, 1);
  } finally { await C.drop(); }
});
test('資料庫會擋下不合規的內容', async () => {
  const bad = [[{ title: '沒姓名' }], [{ name: '  ' }], [{ name: 'x', evil: 'y' }], [{ name: 1 }], [{ name: 'x'.repeat(501) }], [[]], ['x'], [F, ['name']], [F, ['nope']], [F, [null]]];
  for (const b of bad) assert.equal((await save(B, ...b)).error?.code, '23514', JSON.stringify(b).slice(0, 80));
});
test('AC12 隱藏欄位不出現在頁面、聯絡人檔與資料庫回應', async () => {
  const rpc = (await anon.rpc('public_card', { p_slug: card.slug })).data;
  assert.deepEqual(Object.keys(rpc).sort(), ['company', 'email', 'name', 'title', 'website']);
  for (const p of ['', '.vcf']) {
    const r = await get('/c/' + card.slug + p), b = await r.text();
    assert.equal(r.status, 200); assert.match(b, /王小明/);
    for (const s of ['0912', '0988', '祕密路', card.id, A.id]) assert.ok(!b.includes(s), s);
    assert.ok(!/<dt>手機|TEL/.test(b)); // 連「有手機但不公開」都不能看出來
  }
});
test('AC3 聯絡人檔格式與中文正確', async () => {
  const r = await get('/c/' + card.slug + '.vcf'), b = await r.text();
  assert.equal(r.headers.get('content-type'), 'text/vcard; charset=utf-8');
  assert.match(b, /^BEGIN:VCARD\r\nVERSION:3\.0\r\nFN:王小明\r\n/); assert.match(b, /URL:https:\/\/example\.com\/\r\n/); assert.match(b, /END:VCARD\r\n$/);
});
test('AC14 名片頁不給搜尋引擎收錄，也不留快取', async () => {
  const r = await get('/c/' + card.slug);
  assert.match(r.headers.get('x-robots-tag'), /noindex/); assert.match(r.headers.get('cache-control'), /no-store/);
});
test('名片內容不能夾帶程式或危險連結', async () => {
  const X = { name: '<img src=x onerror=alert(1)>', website: 'javascript:alert(1)', email: 'a@b.c?bcc=z@z.z', bio: 'a\rTEL:999\r\nEND:VCARD', line: '"><script>1</script>' };
  const { data } = await save(B, X);
  const h = await (await get('/c/' + data.slug)).text();
  assert.deepEqual(h.match(/<script[^>]*>/g), ['<script src="/js/fonts.js" async>', '<script type="module" src="/js/reply.js">']); // 只有自己的一支
  assert.ok(!/<img src=x|href="javascript|href="mailto/.test(h));
  const v = await (await get('/c/' + data.slug + '.vcf')).text();
  assert.ok(!/[\r\n]TEL:999/.test(v)); assert.equal(v.match(/END:VCARD(\r\n)?$/g).length, 1); assert.ok(!/\r(?!\n)/.test(v));
});
test('姓名結尾是表情符號時也能下載', async () => {
  const { data } = await save(B, { name: 'a'.repeat(59) + '😀😀' }, [], (await B.sb.from('my_cards').select('id,version').single()).data);
  assert.equal((await get('/c/' + data.slug + '.vcf')).status, 200);
});
test('AC12 換掉連結後舊的立即失效', async () => {
  const { data: s } = await A.sb.rpc('rotate_card_slug', { p_card: card.id });
  assert.match(s, /^[A-Za-z0-9_-]{16}$/); assert.notEqual(s, card.slug);
  assert.equal((await get('/c/' + card.slug)).status, 404); assert.equal((await get('/c/' + card.slug + '.vcf')).status, 404); assert.equal((await get('/c/' + s)).status, 200);
});
test('亂打的連結顯示白話說明', async () => {
  for (const p of ['/c/abc', '/c/%27or1', '/c/AAAAAAAAAAAAAAAA']) { const r = await get(p); assert.equal(r.status, 404); assert.match(await r.text(), /找不到這張名片/); }
  assert.match(await (await get('/c/abc', { 'accept-language': 'en-US' })).text(), /Card not found/);
});
test('資料庫層最多三張', async () => {
  const C = await newUser();
  try { const rs = await Promise.all(Array.from({ length: 8 }, () => admin.from('my_cards').insert({ owner: C.id, fields: { name: 'n' } })));
    assert.equal(rs.filter(r => !r.error).length, 3);
  } finally { await C.drop(); }
});
test('網址裡的分號要保留', async () => {
  const C = await newUser();
  try { const { data } = await save(C, { name: 'n', website: 'https://example.com/a;lang=zh\nb.example.com；https://c.example.com/x；y' });
    const v = await (await get('/c/' + data.slug + '.vcf')).text(); assert.match(v, /URL:https:\/\/example\.com\/a;lang=zh\r\n/); assert.match(v, /URL:https:\/\/b\.example\.com\//); assert.match(v, /URL:https:\/\/c\.example\.com\/x%EF%BC%9By\r\n/);
  } finally { await C.drop(); }
});
test('在 LINE 裡打開時，存檔與做名片都改用外部瀏覽器', async () => {
  const C = await newUser();
  try { const { data } = await save(C, { name: 'n' }); const h = await (await get('/c/' + data.slug, { 'user-agent': 'Mozilla/5.0 (iPhone) Safari Line/14.0' })).text();
    assert.ok(h.includes(`/c/${data.slug}.vcf?openExternalBrowser=1`)); assert.ok(h.includes('href="/?openExternalBrowser=1"'));
    assert.equal((await get(`/c/${data.slug}.vcf?openExternalBrowser=1`)).headers.get('content-type'), 'text/vcard; charset=utf-8');
  } finally { await C.drop(); }
});
test('刪除帳號後名片一起消失', async () => {
  const C = await newUser(); const { data } = await save(C, { name: 'n' });
  await C.drop(); assert.equal((await get('/c/' + data.slug)).status, 404);
});
