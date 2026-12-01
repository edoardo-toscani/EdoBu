-- EdoBu: automatic N26 sync through Enable Banking (Phase E)
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0008 Bank sync
--
-- What this adds:
--   1. bank_connections: one row per time I connect N26. The connection details
--      that only the server needs (the Enable Banking session and the one-time
--      check code) are written by the "bank" Edge Function only. The app can READ
--      the harmless columns (status, access end date, last sync, balance) and
--      can't change or even see the rest.
--   2. transactions.needs_review: payments the sync wasn't sure about (new
--      shops, transfers to people), shown in "To review".

-- ---------------------------------------------------------------------------
-- 1. Bank connections
-- ---------------------------------------------------------------------------
create table public.bank_connections (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  bank            text not null default 'N26',
  country         text not null default 'IT',
  status          text not null default 'pending'
                  check (status in ('pending', 'active', 'expired', 'revoked')),
  auth_state      text,          -- one-time check code while I approve at N26 (server only)
  auth_started_at timestamptz,
  session_id      text,          -- Enable Banking session; useless without the private key (server only)
  account_uids    text[] not null default '{}', -- which accounts to read (server only)
  valid_until     timestamptz,   -- when N26's permission ends and I need to renew it
  last_synced_at  timestamptz,
  balance         numeric(12, 2),
  balance_at      timestamptz,
  created_at      timestamptz not null default now()
);

create index bank_connections_user_idx on public.bank_connections (user_id, created_at desc);

alter table public.bank_connections enable row level security;

-- I can only ever see my own connections, and only read them
create policy "Read own bank connections" on public.bank_connections
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Logged-out visitors: nothing. Logged in: read only the harmless columns.
revoke all on public.bank_connections from anon, authenticated;
grant select (id, user_id, bank, country, status, valid_until, last_synced_at, balance, balance_at, created_at)
  on public.bank_connections to authenticated;

-- The Edge Function works with the server-only key (never in the app or the repo)
grant all on public.bank_connections to service_role;

-- ---------------------------------------------------------------------------
-- 2. "To review" flag on transactions
-- ---------------------------------------------------------------------------
alter table public.transactions
  add column needs_review boolean not null default false;

create index transactions_review_idx on public.transactions (user_id) where needs_review;

-- ---------------------------------------------------------------------------
-- Check: should show two rows, "bank_connections | true" and "transactions | true"
-- (true = Row Level Security is on)
-- ---------------------------------------------------------------------------
select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('bank_connections', 'transactions')
order by 1;
