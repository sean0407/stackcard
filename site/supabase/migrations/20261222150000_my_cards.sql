-- 我的電子名片。每列屬於一位使用者；公開頁只能透過 public_card() 拿到允許顯示的欄位。

create function public.card_fields_ok(f jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(f) is distinct from 'object' then false else
    coalesce(length(btrim(f->>'name')), 0) > 0
    and not exists (
      select 1 from jsonb_each(f) e
      where e.key <> all (array['name','nameAlt','title','company','dept','mobile','phone','email','website','address','line','social','bio'])
         or jsonb_typeof(e.value) <> 'string'
         or length(e.value #>> '{}') > 500)
  end
$$;

create function public.new_card_slug() returns text
language sql volatile set search_path = '' as $$
  -- 12 bytes = 96 bits，base64url 剛好 16 個字、沒有補位
  select translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/', '-_')
$$;

create table public.my_cards (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null unique default public.new_card_slug(),
  fields jsonb not null check (public.card_fields_ok(fields)),
  hidden text[] not null default '{}' check (
    array_position(hidden, null) is null
    and hidden <@ array['nameAlt','title','company','dept','mobile','phone','email','website','address','line','social','bio']),
  version integer not null default 1, -- 內容每改一次加一，用來擋下舊分頁的覆蓋
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index my_cards_owner_idx on public.my_cards (owner, created_at);

alter table public.my_cards enable row level security;
revoke all on public.my_cards from anon, authenticated;
grant select, delete on public.my_cards to authenticated;
-- 新增與修改只能走 save_card()，換連結只能走 rotate_card_slug()

create policy my_cards_select on public.my_cards for select to authenticated using (owner = (select auth.uid()));
create policy my_cards_delete on public.my_cards for delete to authenticated using (owner = (select auth.uid()));

create function public.my_cards_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(new.owner::text, 0));
    if (select count(*) from public.my_cards where owner = new.owner) >= 3 then
      raise exception 'card_limit' using errcode = 'P0001';
    end if;
  elsif (new.fields, new.hidden) is distinct from (old.fields, old.hidden) then
    new.version := old.version + 1;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger my_cards_before_write before insert or update on public.my_cards
  for each row execute function public.my_cards_before_write();

-- 公開頁：只回傳有內容且沒有隱藏的欄位；不回傳擁有者、id，也不透露有哪些欄位被隱藏。
create function public.public_card(p_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (select jsonb_object_agg(e.key, e.value) from jsonb_each_text(c.fields) e
          where e.key <> all (c.hidden) and btrim(e.value) <> '')
  from public.my_cards c where c.slug = p_slug
$$;

-- 儲存名片。p_owner 是使用者按下儲存時的帳號，和目前登入的不同就拒絕，避免途中換帳號寫錯人。
-- p_card 為 null 代表第一次建立；p_version 是畫面載入時的版本，對不上就拒絕，不蓋掉別處的修改。
create function public.save_card(p_owner uuid, p_card uuid, p_version integer, p_fields jsonb, p_hidden text[])
returns table (id uuid, slug text, version integer, fields jsonb, hidden text[])
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare r public.my_cards;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid() then
    raise exception 'account_changed' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 0));
  if p_card is null then
    if exists (select 1 from public.my_cards c where c.owner = p_owner) then
      raise exception 'card_conflict' using errcode = 'P0001';
    end if;
    insert into public.my_cards (owner, fields, hidden) values (p_owner, p_fields, p_hidden) returning * into r;
  else
    update public.my_cards c set fields = p_fields, hidden = p_hidden
      where c.id = p_card and c.owner = p_owner and c.version = p_version returning * into r;
    if not found then raise exception 'card_conflict' using errcode = 'P0001'; end if;
  end if;
  return query select r.id, r.slug, r.version, r.fields, r.hidden;
end $$;

-- 換掉連結：舊的立即失效。
create function public.rotate_card_slug(p_card uuid) returns text
language sql volatile security definer set search_path = '' as $$
  update public.my_cards set slug = public.new_card_slug()
  where id = p_card and owner = auth.uid() returning slug
$$;

revoke all on function public.card_fields_ok(jsonb), public.new_card_slug(), public.my_cards_before_write(),
  public.public_card(text), public.rotate_card_slug(uuid), public.save_card(uuid, uuid, integer, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.public_card(text) to anon, authenticated;
grant execute on function public.rotate_card_slug(uuid), public.save_card(uuid, uuid, integer, jsonb, text[]) to authenticated;
