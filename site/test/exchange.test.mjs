import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { anon, clearHits as clear, dbUrl, newUser, save, sql } from './helpers.mjs';
const COLS = 'id,status,fields,registered';
let A, B, a, b;
before(async () => { clear(); A = await newUser(); B = await newUser();
  a = (await save(A, { name: '甲', mobile: '0911000111', email: 'a@x.test' }, ['mobile'])).data; b = (await save(B, { name: '乙', email: 'b@x.test' })).data; });
after(async () => { await A?.drop(); await B?.drop(); });
const reply = (slug, fields, key = randomUUID(), sb = anon) => sb.rpc('submit_reply', { p_slug: slug, p_fields: fields, p_key: key });
const box = u => u.sb.from('contacts').select(COLS).order('created_at').then(r => { assert.ifError(r.error); return r.data; });

test('AC4 沒註冊的人回傳：先待確認，收下才進名片匣，重送不會變兩筆', async () => {
  const k = randomUUID(), f = { name: '訪客', mobile: '0922333444' };
  for (let i = 0; i < 3; i++) assert.ifError((await reply(a.slug, f, k)).error);
  let r = await box(A); assert.equal(r.length, 1); assert.deepEqual([r[0].status, r[0].fields, r[0].registered], ['pending', f, false]);
  assert.ifError((await A.sb.from('contacts').update({ status: 'kept' }).eq('id', r[0].id)).error);
  r = await box(A); assert.equal(r[0].status, 'kept'); assert.ok((await A.sb.from('contacts').update({ status: 'pending' }).eq('id', r[0].id)).error);
});
test('回傳內容不合規就拒絕', async () => {
  for (const f of [{ name: '只有姓名' }, { name: 'x', mobile: '  ' }, { mobile: '0911' }, { name: 'x', email: 'a@b.c', evil: '1' }, null, [], { name: 'x', email: 'e'.repeat(201) }, { name: 'x', line: 'y', bio: '長文' }, { name: 'x', phone: '02-1234' }])
    assert.equal((await reply(a.slug, f)).error?.message, 'bad_input', JSON.stringify(f)?.slice(0, 60));
  assert.equal((await reply('AAAAAAAAAAAAAAAA', { name: 'x', line: 'y' })).data, 'no_card');
});
test('AC5 雙方都有帳號：一次確認兩邊都有，重複與同時按都不會變兩筆，不帶出隱藏欄位', async () => {
  const go = (u, s) => u.sb.rpc('exchange_cards', { p_owner: u.id, p_slug: s });
  const rs = await Promise.all([go(B, a.slug), go(A, b.slug), go(B, a.slug), go(A, b.slug)]); rs.forEach(r => assert.ifError(r.error));
  const x = (await box(A)).filter(c => c.registered), y = (await box(B)).filter(c => c.registered);
  assert.equal(x.length, 1); assert.equal(y.length, 1); assert.equal(x[0].status, 'kept'); assert.equal(y[0].status, 'kept');
  assert.deepEqual(x[0].fields, b.fields); assert.deepEqual(y[0].fields, { name: '甲', email: 'a@x.test' });
  assert.equal((await go(A, a.slug)).error?.message, 'own_card');
  assert.equal((await A.sb.rpc('exchange_cards', { p_owner: B.id, p_slug: b.slug })).error?.message, 'account_changed');
  assert.equal((await anon.rpc('exchange_cards', { p_owner: A.id, p_slug: b.slug })).error?.code, '42501');
  const C = await newUser(); try { assert.equal((await go(C, a.slug)).error?.message, 'no_own_card'); } finally { await C.drop(); }
});
test('AC13 名片匣、封鎖名單、檢舉都不能越權', async () => {
  const id = (await box(A))[0].id;
  assert.deepEqual((await B.sb.from('contacts').select(COLS).eq('id', id)).data, []);
  assert.deepEqual((await B.sb.from('contacts').update({ status: 'kept' }).eq('id', id).select('id')).data, []);
  await B.sb.rpc('delete_contact', { p_contact: id }); assert.equal((await box(A)).length, 2);
  assert.equal((await B.sb.rpc('block_contact', { p_contact: id })).error?.message, 'not_found');
  assert.equal((await B.sb.rpc('report_contact', { p_contact: id, p_reason: 'spam', p_detail: '' })).error?.message, 'not_found');
  assert.equal((await A.sb.from('contacts').select('peer')).error?.code, '42501'); // 不外洩對方帳號
  assert.equal((await A.sb.from('blocks').select('peer')).error?.code, '42501');
  for (const q of [A.sb.from('contacts').insert({ owner: A.id, status: 'kept', fields: { name: 'x' } }), A.sb.from('contacts').update({ fields: { name: 'x' } }).eq('id', id), A.sb.from('blocks').insert({ owner: A.id, label: 'x' }), A.sb.from('my_cards').update({ suspended: false }).eq('id', a.id),
    anon.from('contacts').select(COLS), anon.from('blocks').select('id'), anon.from('contacts').delete().eq('id', id), A.sb.from('contacts').delete().eq('id', id), anon.rpc('delete_contact', { p_contact: id }), anon.rpc('block_contact', { p_contact: id }), anon.rpc('report_contact', { p_contact: id, p_reason: 'spam', p_detail: '' })]) assert.equal((await q).error?.code, '42501');
  assert.ok((await A.sb.schema('private').from('reports').select('*')).error);
  assert.equal((await box(A)).length, 2);
});
test('AC14 封鎖後對方換方式再送也收不到，對方不會知道；解除後恢復', async () => {
  const C = await newUser(), D = await newUser();
  try {
    const c = (await save(C, { name: '丙', email: 'c@x.test' })).data; const d = (await save(D, { name: '丁', email: 'Ding@x.test' })).data;
    await reply(c.slug, { name: '騷擾', mobile: '+886 912-345-678' }); await reply(c.slug, { name: '騷擾2', mobile: '0912345678', email: 'z@z.test' });
    await C.sb.rpc('block_contact', { p_contact: (await box(C))[0].id }); assert.equal((await box(C)).length, 0);
    assert.ifError((await reply(c.slug, { name: '換名字', mobile: '0912 345 678' })).error); assert.equal((await box(C)).length, 0);
    await D.sb.rpc('exchange_cards', { p_owner: D.id, p_slug: c.slug }); await C.sb.rpc('block_contact', { p_contact: (await box(C))[0].id });
    for (const [u, s] of [[D, c.slug], [C, d.slug]]) assert.equal((await u.sb.rpc('exchange_cards', { p_owner: u.id, p_slug: s })).error?.message, 'cannot_exchange');
    assert.ifError((await reply(c.slug, { name: '丁', email: 'ding@X.test' })).error); assert.equal((await box(C)).length, 0);
    const bl = (await C.sb.from('blocks').select('id,label')).data; assert.equal(bl.length, 2);
    await C.sb.from('blocks').delete().in('id', bl.map(x => x.id)); await reply(c.slug, { name: '丁', email: 'ding@x.test' }); assert.equal((await box(C)).length, 1);
  } finally { await C.drop(); await D.drop(); }
});
test('AC14 大量回傳會被擋下，同時送也一樣', async () => {
  clear(); const C = await newUser(); const c = (await save(C, { name: 'n' })).data;
  try { const rs = await Promise.all(Array.from({ length: 30 }, (_, i) => reply(c.slug, { name: 'n' + i, line: 'l' + i })));
    assert.equal(rs.filter(r => !r.error).length, 20); assert.ok(rs.filter(r => r.error).every(r => r.error.message === 'rate_limited')); assert.equal((await box(C)).length, 20);
    assert.equal(sql(`select count(*) from private.rate_hits where bucket='reply-to:${C.id}'`), '20');
  } finally { clear(); await C.drop(); }
});
test('AC14 猜連結會被擋下，正常看名片不受影響', async () => {
  clear(); try {
    sql(`do $$ begin perform set_config('request.headers','{"cf-connecting-ip":"203.0.113.9"}',true); for i in 1..299 loop perform private.hit('miss:'||private.caller(),300,'10 minutes'); end loop; end $$`);
    const as = (ip, s) => sql(`begin; select set_config('request.headers','{"cf-connecting-ip":"${ip}"}',true); select public.public_card('${s}') is null; commit`);
    assert.match(as('203.0.113.9', 'AAAAAAAAAAAAAAAA'), /\nt\n/); assert.throws(() => as('203.0.113.9', 'AAAAAAAAAAAAAAAA')); assert.match(as('203.0.113.9', a.slug), /\nf\n/); assert.match(as('203.0.113.10', 'AAAAAAAAAAAAAAAA'), /\nt\n/);
    assert.equal(sql("select count(*) from private.rate_hits where bucket like '%203.0.113%'"), '0'); // 不存位址原文
  } finally { clear(); }
});
test('AC14 檢舉會留下紀錄；停用的名片打不開，本人也不能自己解除', async () => {
  const C = await newUser(); const c = (await save(C, { name: '假冒', mobile: '0900999888' }, ['mobile'])).data;
  try {
    assert.ifError((await anon.rpc('report_card', { p_slug: c.slug, p_reason: 'impersonation', p_detail: '說明' })).error);
    assert.ok((await anon.rpc('report_card', { p_slug: c.slug, p_reason: 'nope', p_detail: '' })).error);
    assert.equal(sql(`select kind||reason||detail||(snapshot ? 'mobile') from private.reports where card='${c.id}'`), 'cardimpersonation說明false');
    sql(`update public.my_cards set suspended=true where id='${c.id}'`); assert.equal((await anon.rpc('public_card', { p_slug: c.slug })).data, null);
    const s = (await C.sb.rpc('rotate_card_slug', { p_card: c.id })).data; assert.equal((await anon.rpc('public_card', { p_slug: s })).data, null);
  } finally { await C.drop(); }
});
test('刪除帳號：自己的名片匣消失，對方手上的還在', async () => {
  const C = await newUser(); await save(C, { name: '戊' }); await C.sb.rpc('exchange_cards', { p_owner: C.id, p_slug: a.slug });
  await C.drop(); assert.equal(sql(`select count(*) from public.contacts where owner='${C.id}'`), '0'); assert.ok((await box(A)).some(x => x.fields.name === '戊'));
});

test('審查：對回傳、交換、檢舉亂猜連結也會計次', async () => {
  clear(); const bad = 'AAAAAAAAAAAAAAAA';
  try {
    assert.equal((await reply(bad, { name: 'x', line: 'y' })).data, 'no_card'); assert.equal((await B.sb.rpc('exchange_cards', { p_owner: B.id, p_slug: bad })).data, 'no_card'); assert.equal((await anon.rpc('report_card', { p_slug: bad, p_reason: 'spam', p_detail: '' })).data, 'no_card');
    assert.equal(sql("select count(*) from private.rate_hits where bucket like 'miss:%'"), '3');
  } finally { clear(); }
});
test('審查：被封鎖的人不會用掉收件人的額度，重送的反應也和一般人一樣', async () => {
  clear(); const C = await newUser(); const c = (await save(C, { name: 'n' })).data; const f = { name: '壞人', mobile: '0977000111' };
  try {
    await reply(c.slug, f); await C.sb.rpc('block_contact', { p_contact: (await box(C))[0].id }); clear(); const k = randomUUID();
    for (let i = 0; i < 3; i++) assert.equal((await reply(c.slug, f, k)).data, 'ok');
    assert.equal(sql("select count(*) from private.rate_hits where bucket like 'reply-to:%'"), '0'); assert.equal(sql("select count(*) from private.rate_hits where bucket like 'reply:%'"), '2'); // 一次送出記兩格，重送不再記
  } finally { clear(); await C.drop(); }
});
test('審查：檢舉內容不合規時，錯誤不帶出對方帳號編號', async () => {
  const id = (await box(B))[0].id;
  for (const [r, d] of [['nope', ''], [null, ''], ['spam', 'x'.repeat(501)]]) for (const q of [anon.rpc('report_card', { p_slug: a.slug, p_reason: r, p_detail: d }), B.sb.rpc('report_contact', { p_contact: id, p_reason: r, p_detail: d })]) {
    const { error } = await q; assert.equal(error?.message, 'bad_input'); assert.ok(!JSON.stringify(error).includes(A.id)); }
});
test('審查：對方刪帳號重來，封鎖仍有效；同時封鎖只留一筆；不誤擋同公司總機', async () => {
  clear(); const C = await newUser(), D = await newUser(), E = await newUser();
  try {
    const c = (await save(C, { name: '丙' })).data; await save(D, { name: '丁', mobile: '0955666777', phone: '02-2222-3333' }); await D.sb.rpc('exchange_cards', { p_owner: D.id, p_slug: c.slug });
    const id = (await box(C))[0].id; await Promise.all([1, 2, 3].map(() => C.sb.rpc('block_contact', { p_contact: id }))); assert.equal((await C.sb.from('blocks').select('id')).data.length, 1);
    await D.drop(); await reply(c.slug, { name: '丁二', mobile: '0955-666-777' }); assert.equal((await box(C)).length, 0);
    await save(E, { name: '同事', phone: '02-2222-3333' }); assert.equal((await E.sb.rpc('exchange_cards', { p_owner: E.id, p_slug: c.slug })).data, 'ok');
  } finally { await C.drop(); await E.drop(); }
});
test('審查：刪除過的人再來交換要先待確認；自己主動交換就直接收下', async () => {
  const C = await newUser(), D = await newUser(); const c = (await save(C, { name: '丙' })).data, d = (await save(D, { name: '丁' })).data;
  const go = (u, s) => u.sb.rpc('exchange_cards', { p_owner: u.id, p_slug: s });
  try {
    await go(D, c.slug); assert.equal((await box(C))[0].status, 'kept'); await C.sb.rpc('delete_contact', { p_contact: (await box(C))[0].id });
    await go(D, c.slug); assert.equal((await box(C))[0].status, 'pending'); await go(C, d.slug); const r = await box(C); assert.equal(r.length, 1); assert.equal(r[0].status, 'kept');
  } finally { await C.drop(); await D.drop(); }
});
test('審查：名片被停用後，不能刪掉重建', async () => {
  const C = await newUser(); const c = (await save(C, { name: 'x' })).data;
  try { sql(`update public.my_cards set suspended=true where id='${c.id}'`); assert.deepEqual((await C.sb.from('my_cards').delete().eq('id', c.id).select('id')).data, []); assert.ok((await save(C, { name: 'y' })).error); }
  finally { await C.drop(); }
});

test('複審：刪除後用原本的 key 重送，不會再出現', async () => {
  const C = await newUser(); const c = (await save(C, { name: 'x' })).data, k = randomUUID();
  try { await reply(c.slug, { name: 'n', line: 'l' }, k); await C.sb.rpc('delete_contact', { p_contact: (await box(C))[0].id }); assert.equal((await reply(c.slug, { name: 'n', line: 'l' }, k)).data, 'ok'); assert.equal((await box(C)).length, 0); } finally { await C.drop(); }
});
test('複審：刪除和交換同時進行，不會死結，也不會直接塞回已收下', async () => {
  clear(); const C = await newUser(), D = await newUser(); const c = (await save(C, { name: '丙' })).data, d = (await save(D, { name: '丁' })).data;
  const go = (u, s) => u.sb.rpc('exchange_cards', { p_owner: u.id, p_slug: s }), del = id => C.sb.rpc('delete_contact', { p_contact: id });
  try {
    for (let i = 0; i < 12; i++) {
      await go(C, d.slug); const id = (await box(C))[0].id; let rs = await Promise.all([del(id), go(D, c.slug), go(D, c.slug)]); rs.forEach(r => assert.ifError(r.error)); assert.ok((await box(C)).every(x => x.status === 'pending'));
      await go(D, c.slug); rs = await Promise.all([go(C, d.slug), del((await box(C))[0].id), go(D, c.slug)]); rs.forEach(r => assert.ifError(r.error)); assert.ok((await box(C)).length <= 1); clear();
    }
  } finally { await C.drop(); await D.drop(); }
});
test('複審：待確認滿了，刪除過的人也不能再塞進來', async () => {
  clear(); const C = await newUser(), D = await newUser(); const c = (await save(C, { name: '丙' })).data; await save(D, { name: '丁' }); const go = () => D.sb.rpc('exchange_cards', { p_owner: D.id, p_slug: c.slug });
  try { await go(); await C.sb.rpc('delete_contact', { p_contact: (await box(C))[0].id }); sql(`insert into public.contacts (owner,status,fields) select '${C.id}','pending','{"name":"x"}' from generate_series(1,300)`); assert.equal((await go()).error?.message, 'rate_limited'); }
  finally { await C.drop(); await D.drop(); }
});

test('複審：封鎖時，另一個分頁剛收下的名片不會被一起刪掉', async () => {
  clear(); const C = await newUser(); const c = (await save(C, { name: '丙' })).data;
  try {
    await reply(c.slug, { name: '甲', line: 'same' }); await reply(c.slug, { name: '乙', line: 'same' }); const [x, y] = await box(C);
    const other = spawn('psql', [dbUrl, '-qc', `begin; update public.contacts set status='kept' where id='${y.id}'; select pg_sleep(1.2); commit`], { stdio: 'ignore' }), end = new Promise(r => other.on('close', r));
    await new Promise(r => setTimeout(r, 500)); assert.ifError((await C.sb.rpc('block_contact', { p_contact: x.id })).error); await end;
    const r = await box(C); assert.equal(r.length, 1); assert.equal(r[0].id, y.id);
  } finally { await C.drop(); }
});
