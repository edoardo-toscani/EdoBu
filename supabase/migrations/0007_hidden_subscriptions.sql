-- EdoBu: remember which detected "subscriptions" I said aren't subscriptions (Phase D)
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0007 Hidden subscriptions

alter table public.user_settings
  add column hidden_subscriptions text[] not null default '{}'; -- shop names, lower case

-- Should show one row: hidden_subscriptions | ARRAY
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'user_settings' and column_name = 'hidden_subscriptions';
