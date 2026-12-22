/* 瀏覽器能叫用的資料庫動作。只有這張表列出的能執行；看得到什麼由資料庫規則決定。每個動作回傳一欄 r。 */
const J = v => JSON.stringify(v ?? null), CARD = 'id, slug, version, fields, hidden';
const HIDDEN = n => `array(select jsonb_array_elements_text($${n}::jsonb))`;
export const OPS = {
  me: [`select app.me() as r`, () => []],
  my_card: [`select (select to_jsonb(c) from (select ${CARD} from public.my_cards order by created_at limit 1) c) as r`, () => []],
  // 帳號與名片在同一次讀出，不會把兩個人的資料配在一起。給公開名片頁用，不公開的欄位不送出去
  mine: [`select case when auth.uid() is null then null else jsonb_build_object('id', auth.uid(), 'cards', coalesce((select jsonb_agg(to_jsonb(c)) from (select slug, fields - hidden as fields from public.my_cards order by created_at limit 3) c), '[]')) end as r`, () => []],
  save_card: [`select to_jsonb(c) as r from public.save_card($1::uuid, $2::uuid, $3::integer, $4::jsonb, ${HIDDEN(5)}) c`, b => [b.p_owner, b.p_card, b.p_version, J(b.p_fields), J(b.p_hidden ?? [])]],
  rotate_card_slug: [`select public.rotate_card_slug($1::uuid) as r`, b => [b.p_card]],
  contacts: [`select coalesce(jsonb_agg(to_jsonb(c)), '[]') as r from (select id, status, fields, registered, created_at from public.contacts
    where status = $1::text and ($2::timestamptz is null or created_at < $2::timestamptz or (created_at = $2::timestamptz and id > $3::uuid))
    order by created_at desc, id limit least(greatest($4::integer, 1), 1000)) c`, b => [b.status, b.last?.created_at, b.last?.id, b.n]],
  blocks: [`select coalesce(jsonb_agg(to_jsonb(b)), '[]') as r from (select id, label from public.blocks order by created_at desc limit 200) b`, () => []],
  keep: [`with k as (update public.contacts set status = 'kept' where id = $1::uuid returning id) select (select to_jsonb(id) from k) as r`, b => [b.id]],
  unblock: [`with k as (delete from public.blocks where id = $1::uuid returning id) select to_jsonb(count(*)) as r from k`, b => [b.id]],
  delete_contact: [`select public.delete_contact($1::uuid)::text as r`, b => [b.p_contact]],
  block_contact: [`select public.block_contact($1::uuid)::text as r`, b => [b.p_contact]],
  report_contact: [`select public.report_contact($1::uuid, $2::text, $3::text)::text as r`, b => [b.p_contact, b.p_reason, b.p_detail]],
  submit_reply: [`select public.submit_reply($1::text, $2::jsonb, $3::uuid) as r`, b => [b.p_slug, J(b.p_fields), b.p_key]],
  exchange_cards: [`select public.exchange_cards($1::uuid, $2::text) as r`, b => [b.p_owner, b.p_slug]],
  report_card: [`select public.report_card($1::text, $2::text, $3::text) as r`, b => [b.p_slug, b.p_reason, b.p_detail]],
  public_card: [`select public.public_card($1::text) as r`, b => [b.p_slug]]
};
/* 認人、換身分、做事，三句在同一筆交易裡。 */
export async function act(run, name, body, { token = null, ip = '', expect = null } = {}) {
  const [text, params] = OPS[name];
  const rows = await run([
    { text: 'select app.begin($1::text, $2::text, $3::uuid)', params: [token, ip, expect] },
    { text: `select set_config('role', case when auth.uid() is null then 'anon' else 'authenticated' end, true)`, params: [] },
    { text, params: params(body).map(v => v ?? null) }
  ]);
  return rows[2][0]?.r ?? null;
}
