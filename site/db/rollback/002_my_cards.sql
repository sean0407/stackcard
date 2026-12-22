-- 回滾 20261222150000_my_cards.sql。會刪除所有電子名片，正式環境執行前先備份並問 Sean。
drop function if exists public.save_card(uuid, uuid, integer, jsonb, text[]);
drop function if exists public.rotate_card_slug(uuid);
drop function if exists public.public_card(text);
drop table if exists public.my_cards;
drop function if exists public.my_cards_before_write();
drop function if exists public.new_card_slug();
drop function if exists public.card_fields_ok(jsonb);
