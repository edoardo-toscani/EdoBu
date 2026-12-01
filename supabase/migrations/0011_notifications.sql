-- EdoBu: phone notifications and the scheduled N26 sync (Phase H)
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0011 Notifications
--
-- What this adds:
--   1. push_subscriptions: the devices I turned notifications on for (the
--      browser's push address and its keys; useless to anyone but the server).
--   2. notification_log: what's been sent, so nothing is sent twice
--      (server only; the app can't read or write it).
--   3. user_settings.notify: which kinds of notification I want.
--   4. A random password in Supabase Vault that only the scheduler and the server
--      know, and a check the server uses ("is this really the scheduler?").
--   5. The schedule: three times a day, the scheduler asks the bank function to
--      sync N26 and send any notifications (7:00, 12:00, 19:00 UTC = 8:00, 13:00,
--      20:00 in Italy in winter, an hour later in summer).

-- ---------------------------------------------------------------------------
-- 1. Devices with notifications on
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint   text not null unique,  -- the browser's push address
  p256dh     text not null,         -- the browser's public key (to encrypt messages for it)
  auth       text not null,         -- the browser's shared secret for those messages
  device     text,                  -- e.g. "Android · Chrome", to tell devices apart
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

create policy "Own devices only" on public.push_subscriptions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- ---------------------------------------------------------------------------
-- 2. What's been sent (server only: RLS on and no policy = the app can't touch it)
-- ---------------------------------------------------------------------------
create table public.notification_log (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  key     text not null,            -- e.g. "budget|<id>|2026-12|90"
  sent_at timestamptz not null default now(),
  unique (user_id, key)
);

alter table public.notification_log enable row level security;
revoke all on public.notification_log from anon, authenticated;
grant all on public.notification_log to service_role;

-- ---------------------------------------------------------------------------
-- 3. Which notifications I want
-- ---------------------------------------------------------------------------
alter table public.user_settings
  add column notify jsonb not null default '{"payments": true, "budgets": true, "bank": true, "review": true}';

-- ---------------------------------------------------------------------------
-- 4. The scheduler's password (random, kept in Vault, never shown in the app)
-- ---------------------------------------------------------------------------
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'edobu_cron_secret', 'Proves a request comes from the EdoBu scheduler');

-- The server asks "is this the scheduler's password?" and only gets yes or no
create or replace function public.cron_secret_matches(candidate text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from vault.decrypted_secrets
    where name = 'edobu_cron_secret' and decrypted_secret = candidate
  );
$$;

revoke all on function public.cron_secret_matches(text) from public, anon, authenticated;
grant execute on function public.cron_secret_matches(text) to service_role;

-- ---------------------------------------------------------------------------
-- 5. The schedule
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'edobu-sync-' || slot,
  hour || ' * * *',
  format(
    $job$
    select net.http_post(
      url := 'https://akqanapyteyofwuohirl.supabase.co/functions/v1/bank',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'edobu_cron_secret')
      ),
      body := jsonb_build_object('action', 'cron', 'slot', %L),
      timeout_milliseconds := 60000
    );
    $job$,
    slot
  )
)
from (values ('morning', '0 7'), ('midday', '0 12'), ('evening', '0 19')) as s (slot, hour);

-- ---------------------------------------------------------------------------
-- Check: three scheduled jobs, edobu-sync-evening / -midday / -morning
-- ---------------------------------------------------------------------------
select jobname, schedule from cron.job where jobname like 'edobu-sync-%' order by jobname;
