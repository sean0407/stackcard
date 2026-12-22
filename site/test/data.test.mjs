import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { anon, newUser, site } from './helpers.mjs';
let A, B, web, card;
const F = { name: '王小明', title: '業務', company: '測試公司', mobile: '0912-345-678 / 0988 111 222', email: 'ming@example.com', address: '台北市祕密路 1 號', website: 'example.com' };
before(async () => {
  A = await newUser(); B = await newUser(); web = await site();
  const r = await A.sb.from('my_cards').insert({ fields: F, hidden: ['mobile', 'address'] }).select().single();
  assert.ifError(r.error); card = r.data;
});
after(async () => { web?.close(); await A?.drop(); await B?.drop(); });
const get = (p, h = {}) => fetch(web.base + p, { headers: { 'accept-language': 'zh-TW', ...h } });

test('AC13 別人與沒登入的人都不能讀、改、刪、換連結', async () => {
  assert.deepEqual((await B.sb.from('my_cards').select('*')).data, []);
  assert.deepEqual((await B.sb.from('my_cards').update({ fields: { name: 'x' } }).eq('id', card.id).select()).data, []);
  assert.deepEqual((await B.sb.from('my_cards').delete().eq('id', card.id).select()).data, []);
  assert.equal((await B.sb.rpc('rotate_card_slug', { p_card: card.id })).data, null);
  for (const q of [anon.from('my_cards').select('*'), anon.from('my_cards').insert({ fields: F }), anon.from('my_cards').update({ fields: F }).eq('id', card.id), anon.from('my_cards').delete().eq('id', card.id), anon.rpc('rotate_card_slug', { p_card: card.id })])
    assert.equal((await q).error?.code, '42501');
  const mine = (await A.sb.from('my_cards').select('*')).data;
  assert.equal(mine.length, 1); assert.equal(mine[0].slug, card.slug); assert.deepEqual(mine[0].fields, F);
});
test('AC13 不能冒用擁有者，也不能自己指定連結', async () => {
  for (const x of [{ owner: A.id }, { slug: 'aaaaaaaaaaaaaaaa' }]) {
    assert.equal((await B.sb.from('my_cards').insert({ fields: F, ...x })).error?.code, '42501');
    assert.equal((await A.sb.from('my_cards').update(x).eq('id', card.id)).error?.code, '42501');
  }
});
test('資料庫會擋下不合規的內容', async () => {
  const bad = [{ fields: { title: '沒姓名' } }, { fields: { name: '  ' } }, { fields: { name: 'x', evil: 'y' } }, { fields: { name: 1 } }, { fields: { name: 'x'.repeat(501) } }, { fields: [] }, { fields: 'x' }, { fields: F, hidden: ['name'] }, { fields: F, hidden: ['nope'] }, { fields: F, hidden: [null] }];
  for (const b of bad) assert.equal((await B.sb.from('my_cards').insert(b)).error?.code, '23514', JSON.stringify(b).slice(0, 80));
});
test('AC12 隱藏欄位不出現在頁面、聯絡人檔與資料庫回應', async () => {
  const rpc = (await anon.rpc('public_card', { p_slug: card.slug })).data;
  assert.deepEqual(Object.keys(rpc).sort(), ['company', 'email', 'name', 'title', 'website']);
  for (const p of ['', '.vcf']) {
    const r = await get('/c/' + card.slug + p), b = await r.text();
    assert.equal(r.status, 200); assert.match(b, /王小明/);
    for (const s of ['0912', '0988', '祕密路', card.id, A.id, 'mobile']) assert.ok(!b.includes(s), s);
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
  const { data } = await B.sb.from('my_cards').insert({ fields: X }).select().single();
  const h = await (await get('/c/' + data.slug)).text();
  assert.ok(!/<img src=x|<script|href="javascript|href="mailto/.test(h));
  const v = await (await get('/c/' + data.slug + '.vcf')).text();
  assert.ok(!/[\r\n]TEL:999/.test(v)); assert.equal(v.match(/END:VCARD(\r\n)?$/g).length, 1); assert.ok(!/\r(?!\n)/.test(v));
});
test('姓名結尾是表情符號時也能下載', async () => {
  const { data } = await B.sb.from('my_cards').insert({ fields: { name: 'a'.repeat(59) + '😀😀' } }).select().single();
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
test('同時建立也最多三張', async () => {
  const C = await newUser();
  try { const rs = await Promise.all(Array.from({ length: 8 }, () => C.sb.from('my_cards').insert({ fields: { name: 'n' } })));
    assert.equal(rs.filter(r => !r.error).length, 3); assert.equal((await C.sb.from('my_cards').select('id')).data.length, 3);
  } finally { await C.drop(); }
});
test('刪除帳號後名片一起消失', async () => {
  const C = await newUser(); const { data } = await C.sb.from('my_cards').insert({ fields: { name: 'n' } }).select().single();
  await C.drop(); assert.equal((await get('/c/' + data.slug)).status, 404);
});
