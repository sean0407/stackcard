-- 帳號、登入狀態與連線身分。網站只用 web 這個身分連線，自己沒有任何資料表權限；
-- 每次請求先用 app.begin() 認人，再換成 anon 或 authenticated，由資料表規則決定看得到什麼。

create schema extensions;
create extension pgcrypto with schema extensions;
create role anon nologin;
create role authenticated nologin;
create role web login noinherit;
grant anon, authenticated to web;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  google_sub text not null unique, -- 用 Google 的固定編號認人；Email 會換人用，不能拿來認
  email text not null default '',
  name text not null default '',
  created_at timestamptz not null default now()
);
create table auth.sessions (
  token_hash bytea primary key, -- 只存雜湊，資料庫外洩也不能拿來登入
  user_id uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '60 days'
);
create index sessions_user_idx on auth.sessions (user_id);
create index sessions_expires_idx on auth.sessions (expires_at);
alter table auth.users enable row level security;
alter table auth.sessions enable row level security;
revoke all on auth.users, auth.sessions from public;

create function auth.uid() returns uuid language sql stable set search_path = '' as $$
  select nullif(current_setting('app.uid', true), '')::uuid
$$;

create schema app;
create function app.hash(p_token text) returns bytea language sql immutable set search_path = '' as $$
  select extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
$$;

-- 認人。p_expect 是頁面以為自己登入的帳號，對不上就整筆拒絕，避免別的分頁換帳號後把兩個人的資料混在一起。
create function app.begin(p_token text, p_ip text, p_expect uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid;
begin
  select s.user_id into u from auth.sessions s where s.token_hash = app.hash(p_token) and s.expires_at > now();
  if p_expect is not null and p_expect is distinct from u then raise exception 'account_changed' using errcode = 'P0001'; end if;
  perform set_config('app.uid', coalesce(u::text, ''), true);
  perform set_config('request.headers', jsonb_build_object('cf-connecting-ip', coalesce(p_ip, ''))::text, true);
end $$;

-- Google 驗過身分後才會呼叫。回傳新的登入碼，並讓這個瀏覽器原本的登入失效。
create function app.sign_in(p_sub text, p_email text, p_name text, p_old text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare u uuid; t text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if coalesce(p_sub, '') = '' then raise exception 'bad_input' using errcode = 'P0001'; end if;
  insert into auth.users as x (google_sub, email, name) values (p_sub, left(coalesce(p_email, ''), 320), left(coalesce(p_name, ''), 200))
    on conflict (google_sub) do update set email = excluded.email, name = excluded.name returning x.id into u;
  delete from auth.sessions s where s.token_hash = app.hash(p_old) or s.expires_at < now();
  insert into auth.sessions (token_hash, user_id) values (app.hash(t), u);
  return t;
end $$;

-- p_expect 同上：畫面還停在甲、瀏覽器已經換成乙時，按登出不能把乙登出
create function app.sign_out(p_token text, p_expect uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.sessions s where s.token_hash = app.hash(p_token) and s.expires_at > now() and s.user_id <> p_expect) then
    raise exception 'account_changed' using errcode = 'P0001';
  end if;
  delete from auth.sessions s where s.token_hash = app.hash(p_token);
end $$;

create function app.me() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'email', u.email, 'name', u.name) from auth.users u where u.id = auth.uid()
$$;

revoke all on all functions in schema app, auth from public;
grant usage on schema app to web, anon, authenticated;
grant usage on schema auth to web, anon, authenticated;
grant execute on function auth.uid() to web, anon, authenticated;
grant execute on function app.begin(text, text, uuid), app.sign_in(text, text, text, text), app.sign_out(text, uuid) to web;
grant execute on function app.me() to anon, authenticated;
