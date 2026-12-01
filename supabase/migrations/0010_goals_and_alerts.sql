-- EdoBu: savings goals and subscription alerts (Phase G)
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0010 Goals and alerts
--
--   1. savings_goals: e.g. "Moving-out fund, €3.000 by September 2027". A goal
--      fills from money I sort into its linked category (e.g. Savings, when I move
--      money to an N26 Space) since it started, plus money I add by hand.
--   2. goal_contributions: money added to (or taken from) a goal by hand.
--   3. user_settings.dismissed_alerts: subscription alerts I tapped "Got it" on.

-- ---------------------------------------------------------------------------
-- 1. Savings goals
-- ---------------------------------------------------------------------------
create table public.savings_goals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name            text not null check (length(trim(name)) > 0),
  target          numeric(12, 2) not null check (target > 0),
  target_date     date,                                      -- reach it by this month (its 1st), or no deadline
  start_date      date not null default current_date,        -- linked savings count from here
  starting_amount numeric(12, 2) not null default 0 check (starting_amount >= 0), -- already saved when created
  category_id     uuid,                                      -- savings category that fills it (optional)
  done            boolean not null default false,            -- reached and put away
  created_at      timestamptz not null default now(),
  unique (id, user_id),                                      -- so contributions can only point at my goals
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);

-- ---------------------------------------------------------------------------
-- 2. Money added to a goal by hand (negative = taken out)
-- ---------------------------------------------------------------------------
create table public.goal_contributions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id    uuid not null,
  amount     numeric(12, 2) not null check (amount <> 0),
  date       date not null default current_date,
  note       text,
  created_at timestamptz not null default now(),
  foreign key (goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade
);

alter table public.savings_goals      enable row level security;
alter table public.goal_contributions enable row level security;

create policy "Own goals only" on public.savings_goals
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own goal contributions only" on public.goal_contributions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.savings_goals, public.goal_contributions from anon;
grant select, insert, update, delete on public.savings_goals, public.goal_contributions to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Subscription alerts I've seen
-- ---------------------------------------------------------------------------
alter table public.user_settings
  add column dismissed_alerts text[] not null default '{}';

-- ---------------------------------------------------------------------------
-- Check: three rows, "goal_contributions | true", "savings_goals | true",
-- "user_settings | true" (true = Row Level Security is on)
-- ---------------------------------------------------------------------------
select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('savings_goals', 'goal_contributions', 'user_settings')
order by 1;
