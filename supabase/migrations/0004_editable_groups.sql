-- EdoBu: editable spending groups (replaces the fixed Needs / Fun / Fixed)
-- Each expense category can belong to one group I create myself.
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0004 Editable groups
-- (The old categories.spend_group column is left alone for now, so the live
--  app keeps working until the new version is online. A later script removes it.)

-- ---------------------------------------------------------------------------
-- Groups table
-- ---------------------------------------------------------------------------
create table public.spend_groups (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (length(trim(name)) > 0),
  color      text,                                -- chart colour slot "1"–"8" from DESIGN.md
  position   integer not null default 0,          -- order in lists
  created_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);

alter table public.spend_groups enable row level security;

create policy "Own groups only" on public.spend_groups
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.spend_groups from anon;
grant select, insert, update, delete on public.spend_groups to authenticated;

-- ---------------------------------------------------------------------------
-- Link categories to a group (deleting a group just leaves its categories without one)
-- ---------------------------------------------------------------------------
alter table public.categories add column group_id uuid;
alter table public.categories
  add constraint categories_group_fk foreign key (group_id, user_id)
  references public.spend_groups (id, user_id) on delete set null (group_id);

-- ---------------------------------------------------------------------------
-- Starting groups for existing accounts, and which categories go in them
-- ---------------------------------------------------------------------------
insert into public.spend_groups (user_id, name, color, position)
select u.user_id, g.name, g.color, g.position
from (select distinct user_id from public.categories) u
cross join (values
  ('Essentials',       '1', 1),
  ('Health & fitness', '3', 2),
  ('Leisure',          '2', 3),
  ('Food out',         '4', 4),
  ('Subscriptions',    '7', 5),
  ('Travel',           '6', 6),
  ('Shared & social',  '5', 7)
) as g (name, color, position)
on conflict (user_id, name) do nothing;

update public.categories c
set group_id = g.id
from public.spend_groups g
join (values
  ('Groceries',              'Essentials'),
  ('Transport',              'Essentials'),
  ('Rent',                   'Essentials'),
  ('Personal care',          'Essentials'),
  ('Health',                 'Health & fitness'),
  ('Sport',                  'Health & fitness'),
  ('Gaming',                 'Leisure'),
  ('Going out & fun',        'Leisure'),
  ('Shopping',               'Leisure'),
  ('Food delivery',          'Food out'),
  ('Eating out',             'Food out'),
  ('Subscriptions',          'Subscriptions'),
  ('Travel',                 'Travel'),
  ('Shared with girlfriend', 'Shared & social'),
  ('Friends (paid back)',    'Shared & social'),
  ('Gifts',                  'Shared & social')
) as m (category_name, group_name) on m.group_name = g.name
where c.user_id = g.user_id and c.type = 'expense' and c.name = m.category_name;

-- Shows each group and how many categories it has
select g.name as "group", count(c.id) as categories
from public.spend_groups g
left join public.categories c on c.group_id = g.id
group by g.name, g.position
order by g.position;
