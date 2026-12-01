-- EdoBu: monthly budgets and a savings goal (Phase C)
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0006 Budgets and goal

-- ---------------------------------------------------------------------------
-- Budgets: a monthly limit for one group OR one category
-- ---------------------------------------------------------------------------
create table public.budgets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  group_id    uuid,
  category_id uuid,
  amount      numeric(12, 2) not null check (amount > 0), -- per month
  created_at  timestamptz not null default now(),
  -- exactly one of group / category
  check ((group_id is null) <> (category_id is null)),
  -- deleting the group or category deletes its budget
  foreign key (group_id, user_id) references public.spend_groups (id, user_id) on delete cascade,
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  -- one budget per group / per category
  unique (user_id, group_id),
  unique (user_id, category_id)
);

alter table public.budgets enable row level security;

create policy "Own budgets only" on public.budgets
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.budgets from anon;
grant select, insert, update, delete on public.budgets to authenticated;

-- ---------------------------------------------------------------------------
-- My settings (one row per user): for now, the savings goal
-- ---------------------------------------------------------------------------
create table public.user_settings (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  savings_goal_pct numeric(5, 2) check (savings_goal_pct > 0 and savings_goal_pct <= 100), -- e.g. 20 = save 20% of income
  updated_at       timestamptz not null default now()
);

alter table public.user_settings enable row level security;

create policy "Own settings only" on public.user_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.user_settings from anon;
grant select, insert, update, delete on public.user_settings to authenticated;

-- Should show two rows: budgets, user_settings
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('budgets', 'user_settings')
order by table_name;
