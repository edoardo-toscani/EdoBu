-- EdoBu: fixes from the independent security review (Dec 2026)
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0013 Review fixes
--
--   1. bank_connections.last_error / last_error_at: when a sync fails (bank down,
--      too many requests), the reason is kept so the Bank screen can show it.
--      The app may read these two columns (they never contain secrets).
--   2. push_subscriptions: only https push addresses can be saved (the server
--      also only sends to known browser push services).

alter table public.bank_connections
  add column last_error    text,
  add column last_error_at timestamptz;

grant select (last_error, last_error_at) on public.bank_connections to authenticated;

alter table public.push_subscriptions
  add constraint push_endpoint_https check (endpoint ~ '^https://');

-- Check: two rows, "last_error" and "last_error_at", both readable by the app
select column_name, privilege_type
from information_schema.column_privileges
where table_schema = 'public' and table_name = 'bank_connections' and grantee = 'authenticated'
  and column_name in ('last_error', 'last_error_at')
order by column_name;
