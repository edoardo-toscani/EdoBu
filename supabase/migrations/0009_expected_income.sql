-- EdoBu: expected income (Phase F)
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0009 Expected income
--
-- Money I know will come in, e.g. "Parents, €600, around the 1st, December 2026
-- only" and "Parents, €300, around the 1st, from January 2027". Home counts it
-- as "still expected" until a payment in its category arrives that month, and
-- the forecast and calendar use it.

create table public.expected_income (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (length(trim(name)) > 0),           -- e.g. "Parents"
  amount       numeric(12, 2) not null check (amount > 0),             -- per month
  day_of_month smallint not null check (day_of_month between 1 and 31), -- roughly when it arrives
  start_month  date not null check (extract(day from start_month) = 1), -- first month (stored as its 1st day)
  end_month    date check (end_month is null or (extract(day from end_month) = 1 and end_month >= start_month)), -- last month, or open-ended
  category_id  uuid not null,                                          -- how to recognise it when it arrives
  created_at   timestamptz not null default now(),
  -- the category must be mine; deleting the category deletes the expectation
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade
);

alter table public.expected_income enable row level security;

create policy "Own expected income only" on public.expected_income
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.expected_income from anon;
grant select, insert, update, delete on public.expected_income to authenticated;

-- Check: should show one row, "expected_income | true" (true = Row Level Security is on)
select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'expected_income';
