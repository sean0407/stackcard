-- 回滾 20261222160000_exchange.sql。會刪除名片匣、封鎖名單與檢舉紀錄，正式環境執行前先備份並問 Sean。
drop function if exists public.report_card(text, text, text), public.report_contact(uuid, text, text), public.block_contact(uuid), public.delete_contact(uuid),
  public.exchange_cards(uuid, text), public.submit_reply(text, jsonb, uuid), public.public_card(text);
drop schema if exists private cascade; -- 先移除，裡面的函式用到下面兩張表
drop table if exists public.blocks, public.contacts;
drop policy if exists my_cards_delete on public.my_cards;
create policy my_cards_delete on public.my_cards for delete to authenticated using (owner = (select auth.uid()));
alter table public.my_cards drop column if exists suspended;
create function public.public_card(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (select jsonb_object_agg(e.key, e.value) from jsonb_each_text(c.fields) e
          where e.key <> all (c.hidden) and btrim(e.value) <> '')
  from public.my_cards c where c.slug = p_slug
$$;
revoke all on function public.public_card(text) from public, anon, authenticated;
grant execute on function public.public_card(text) to anon, authenticated;
