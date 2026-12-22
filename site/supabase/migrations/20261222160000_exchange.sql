-- T2：回傳名片、雙方交換、次數限制、封鎖、檢舉。

create schema private;
revoke all on schema private from public, anon, authenticated;

-- ---------- 次數限制 ----------
-- 網路位址不存原文：加上每次安裝隨機產生的鹽再雜湊，最多留一天。
create table private.salt (id boolean primary key default true check (id), value bytea not null);
insert into private.salt (value) values (extensions.gen_random_bytes(32));
create table private.rate_hits (bucket text not null, at timestamptz not null default now());
create index rate_hits_idx on private.rate_hits (bucket, at);
create index rate_hits_at_idx on private.rate_hits (at);

-- 呼叫者的網路位址。cf-connecting-ip 由 Supabase 前面的 Cloudflare 寫入，呼叫者改不了；本機沒有才看 x-forwarded-for。
create function private.caller() returns text
language plpgsql stable set search_path = '' as $$
declare h jsonb; a text; ip inet;
begin
  h := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  a := btrim(coalesce(nullif(h->>'cf-connecting-ip', ''), split_part(h->>'x-forwarded-for', ',', 1), ''));
  begin
    ip := a::inet;
    if family(ip) = 6 then ip := network(set_masklen(ip, 64)); end if; -- IPv6 一戶通常拿到整段 /64
    a := ip::text;
  exception when others then a := 'unknown';
  end;
  return encode(extensions.digest((select value from private.salt) || convert_to(coalesce(a, 'unknown'), 'UTF8'), 'sha256'), 'hex');
end $$;

-- 超過次數就丟出 rate_limited；沒超過才記一筆。
create function private.hit(p_bucket text, p_max integer, p_window interval) returns void
language plpgsql volatile set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('rate:' || p_bucket, 0));
  if (select count(*) from private.rate_hits where bucket = p_bucket and at > now() - p_window) >= p_max then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into private.rate_hits (bucket) values (p_bucket);
  delete from private.rate_hits where ctid = any (array(
    select ctid from private.rate_hits where at < now() - interval '1 day' order by at limit 200 for update skip locked));
end $$;

-- ---------- 公開名片 ----------
alter table public.my_cards add column suspended boolean not null default false; -- 檢舉成立時由管理者停用；使用者改不了

create function private.visible_fields(c public.my_cards) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_object_agg(e.key, e.value) from jsonb_each_text(c.fields) e
  where e.key <> all (c.hidden) and btrim(e.value) <> ''
$$;

-- 找不到才計次，正常看名片不受影響。
create function private.find_card(p_slug text) returns public.my_cards
language plpgsql volatile set search_path = '' as $$
declare c public.my_cards;
begin
  select * into c from public.my_cards m where m.slug = p_slug and not m.suspended;
  if not found then perform private.hit('miss:' || private.caller(), 300, interval '10 minutes'); end if;
  return c;
end $$;

create or replace function public.public_card(p_slug text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare c public.my_cards;
begin
  c := private.find_card(p_slug);
  return case when c.id is null then null else private.visible_fields(c) end;
end $$;

-- ---------- 名片匣 ----------
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  status text not null check (status in ('pending', 'kept')),
  fields jsonb not null check (public.card_fields_ok(fields)),
  peer uuid references auth.users (id) on delete set null, -- 對方有帳號時才有值，不給前端看
  registered boolean not null default false,
  reply_key uuid,
  created_at timestamptz not null default now()
);
create unique index contacts_peer_idx on public.contacts (owner, peer) where peer is not null;
create unique index contacts_reply_idx on public.contacts (owner, reply_key) where reply_key is not null;
create index contacts_owner_idx on public.contacts (owner, status, created_at desc, id);
create index contacts_peer_fk_idx on public.contacts (peer);

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users (id) on delete cascade,
  label text not null,
  peer uuid references auth.users (id) on delete cascade,
  emails text[] not null default '{}',
  phones text[] not null default '{}',
  lines text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index blocks_owner_idx on public.blocks (owner, created_at desc);
create index blocks_peer_idx on public.blocks (peer);

-- 檢舉：只有管理者在 Supabase 後台看得到。
create table private.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('card', 'contact')),
  card uuid references public.my_cards (id) on delete set null,
  peer uuid references auth.users (id) on delete set null,
  snapshot jsonb not null,
  reason text not null check (reason in ('impersonation', 'spam', 'offensive', 'other')),
  detail text not null default '' check (length(detail) <= 500),
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.contacts enable row level security;
alter table public.blocks enable row level security;
alter table private.reports enable row level security;
alter table private.rate_hits enable row level security;
alter table private.salt enable row level security;
revoke all on public.contacts, public.blocks from anon, authenticated;
grant select (id, owner, status, fields, registered, created_at), delete on public.contacts to authenticated;
grant update (status) on public.contacts to authenticated;
grant select (id, owner, label, created_at), delete on public.blocks to authenticated;
create policy contacts_select on public.contacts for select to authenticated using (owner = (select auth.uid()));
create policy contacts_update on public.contacts for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()) and status = 'kept');
create policy contacts_delete on public.contacts for delete to authenticated using (owner = (select auth.uid()));
create policy blocks_select on public.blocks for select to authenticated using (owner = (select auth.uid()));
create policy blocks_delete on public.blocks for delete to authenticated using (owner = (select auth.uid()));

-- 比對用：Email 轉小寫；電話只留數字、取後 9 碼（和 v1 判斷重複的方式一樣）。
create function private.emails_of(f jsonb) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct m[1]), '{}') from regexp_matches(lower(coalesce(f->>'email', '')), '[^\s;；/,<>]+@[^\s;；/,<>]+', 'g') m
$$;
create function private.phones_of(f jsonb) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct right(d, 9)), '{}') from (
    select regexp_replace(p, '\D', '', 'g') d from regexp_split_to_table(coalesce(f->>'mobile', '') || E'\n' || coalesce(f->>'phone', ''), '\s+/\s+|[\n;；]|#|分機|ext') p) x
  where length(d) >= 8
$$;
create function private.lines_of(f jsonb) returns text[] language sql immutable set search_path = '' as $$
  select case when btrim(coalesce(f->>'line', '')) = '' then '{}'::text[] else array[lower(btrim(f->>'line'))] end
$$;
create function private.is_blocked(p_owner uuid, p_peer uuid, f jsonb) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.blocks b where b.owner = p_owner and (
    (p_peer is not null and b.peer = p_peer) or b.emails && private.emails_of(f) or b.phones && private.phones_of(f) or b.lines && private.lines_of(f)))
$$;

-- 沒註冊也能回傳。p_key 由頁面產生，網路不穩重送時不會變兩筆。
create function public.submit_reply(p_slug text, p_fields jsonb, p_key uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.my_cards;
begin
  if p_key is null or not coalesce(public.card_fields_ok(p_fields), false) or length(p_fields::text) > 4000
     or coalesce(btrim(p_fields->>'mobile'), '') || coalesce(btrim(p_fields->>'phone'), '') || coalesce(btrim(p_fields->>'email'), '') || coalesce(btrim(p_fields->>'line'), '') = '' then
    raise exception 'bad_input' using errcode = 'P0001';
  end if;
  c := private.find_card(p_slug);
  if c.id is null then raise exception 'no_card' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(c.owner::text, 1));
  if exists (select 1 from public.contacts where owner = c.owner and reply_key = p_key) then return; end if;
  -- 展場常共用同一個網路，單一位址不能訂太低
  perform private.hit('reply:' || private.caller(), 30, interval '10 minutes');
  perform private.hit('reply-to:' || c.owner, 100, interval '1 hour');
  if (select count(*) from public.contacts where owner = c.owner and status = 'pending') >= 300 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if private.is_blocked(c.owner, null, p_fields) then return; end if; -- 不告訴對方被封鎖
  insert into public.contacts (owner, status, fields, reply_key) values (c.owner, 'pending', p_fields, p_key);
end $$;

-- 兩個帳號交換：一次確認，兩邊都有。已經有的不重複建立。
create function public.exchange_cards(p_owner uuid, p_slug text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); theirs public.my_cards; mine public.my_cards; a jsonb; b jsonb;
begin
  if me is null or p_owner is distinct from me then raise exception 'account_changed' using errcode = 'P0001'; end if;
  theirs := private.find_card(p_slug);
  if theirs.id is null then raise exception 'no_card' using errcode = 'P0001'; end if;
  if theirs.owner = me then raise exception 'own_card' using errcode = 'P0001'; end if;
  select * into mine from public.my_cards m where m.owner = me and not m.suspended order by m.created_at limit 1;
  if not found then raise exception 'no_own_card' using errcode = 'P0001'; end if;
  perform private.hit('exchange:' || me, 100, interval '1 hour');
  -- 兩人同時互掃時，固定順序上鎖才不會互等
  perform pg_advisory_xact_lock(hashtextextended(least(me, theirs.owner)::text, 1));
  perform pg_advisory_xact_lock(hashtextextended(greatest(me, theirs.owner)::text, 1));
  a := private.visible_fields(theirs); b := private.visible_fields(mine);
  if private.is_blocked(theirs.owner, me, b) or private.is_blocked(me, theirs.owner, a) then
    raise exception 'cannot_exchange' using errcode = 'P0001';
  end if;
  insert into public.contacts (owner, status, fields, peer, registered) values
    (me, 'kept', a, theirs.owner, true), (theirs.owner, 'kept', b, me, true)
  on conflict (owner, peer) where peer is not null do nothing;
end $$;

-- 封鎖：刪掉這筆與同一人的其他待確認，之後對方再送都收不到。
create function public.block_contact(p_contact uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare k public.contacts;
begin
  select * into k from public.contacts where id = p_contact and owner = auth.uid();
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(k.owner::text, 1));
  insert into public.blocks (owner, label, peer, emails, phones, lines)
    values (k.owner, k.fields->>'name', k.peer, private.emails_of(k.fields), private.phones_of(k.fields), private.lines_of(k.fields));
  delete from public.contacts c where c.owner = k.owner and (c.id = k.id
    or (c.status = 'pending' and private.is_blocked(k.owner, c.peer, c.fields)));
end $$;

create function public.report_contact(p_contact uuid, p_reason text, p_detail text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare k public.contacts;
begin
  select * into k from public.contacts where id = p_contact and owner = auth.uid();
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  perform private.hit('report:' || k.owner, 20, interval '1 day');
  insert into private.reports (reporter, kind, peer, snapshot, reason, detail) values (k.owner, 'contact', k.peer, k.fields, p_reason, btrim(coalesce(p_detail, '')));
end $$;

create function public.report_card(p_slug text, p_reason text, p_detail text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.my_cards;
begin
  c := private.find_card(p_slug);
  if c.id is null then raise exception 'no_card' using errcode = 'P0001'; end if;
  perform private.hit('report:' || private.caller(), 20, interval '1 day');
  insert into private.reports (reporter, kind, card, peer, snapshot, reason, detail) values (auth.uid(), 'card', c.id, c.owner, private.visible_fields(c), p_reason, btrim(coalesce(p_detail, '')));
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.public_card(text), public.submit_reply(text, jsonb, uuid), public.exchange_cards(uuid, text),
  public.block_contact(uuid), public.report_contact(uuid, text, text), public.report_card(text, text, text) from public, anon, authenticated;
grant execute on function public.public_card(text), public.submit_reply(text, jsonb, uuid), public.report_card(text, text, text) to anon, authenticated;
grant execute on function public.exchange_cards(uuid, text), public.block_contact(uuid), public.report_contact(uuid, text, text) to authenticated;
grant execute on function public.card_fields_ok(jsonb) to authenticated; -- 收下名片時，資料表檢查會用到
