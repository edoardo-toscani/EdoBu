-- EdoBu: initial database setup (milestone 2)
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
--
-- Three tables: categories, transactions, rules.
-- Every row belongs to one user (user_id), and Row Level Security (RLS)
-- makes sure a logged-in user can only ever see and change their own rows.

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------
create table public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (length(trim(name)) > 0),
  -- income | expense | reimbursement (paid back to me)
  -- transfer (between my own accounts, not spending) | held (money held for others)
  type       text not null check (type in ('income', 'expense', 'reimbursement', 'transfer', 'held')),
  color      text,
  icon       text,
  created_at timestamptz not null default now(),
  unique (user_id, name, type),
  -- lets other tables check that a category belongs to the same user
  unique (id, user_id)
);

-- ---------------------------------------------------------------------------
-- Transactions
-- ---------------------------------------------------------------------------
create table public.transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date        date not null default current_date,
  amount      numeric(12, 2) not null check (amount > 0),   -- always positive; direction says in/out
  direction   text not null check (direction in ('in', 'out')),
  description text,
  merchant    text,
  category_id uuid,
  note        text,
  source      text not null default 'manual' check (source in ('manual', 'csv', 'sync')),
  import_hash text,                                           -- fingerprint to skip duplicate imports
  created_at  timestamptz not null default now(),
  -- the category must belong to the same user; deleting a category leaves the
  -- transaction in place with no category ("Uncategorized")
  foreign key (category_id, user_id) references public.categories (id, user_id)
    on delete set null (category_id),
  unique (user_id, import_hash)
);

create index transactions_user_date_idx on public.transactions (user_id, date desc);

-- ---------------------------------------------------------------------------
-- Rules: "if the description contains X -> category Y"
-- ---------------------------------------------------------------------------
create table public.rules (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  match_text  text not null check (length(trim(match_text)) > 0),
  category_id uuid not null,
  priority    integer not null default 0,
  created_at  timestamptz not null default now(),
  foreign key (category_id, user_id) references public.categories (id, user_id)
    on delete cascade
);

-- ---------------------------------------------------------------------------
-- Security: Row Level Security on every table
-- ---------------------------------------------------------------------------
alter table public.categories   enable row level security;
alter table public.transactions enable row level security;
alter table public.rules        enable row level security;

-- One policy per table: a logged-in user can read/add/edit/delete only rows
-- where user_id is their own id. Logged-out visitors get nothing.
create policy "Own categories only" on public.categories
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own transactions only" on public.transactions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Own rules only" on public.rules
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Only logged-in users may use these tables at all (RLS then narrows to own rows).
revoke all on public.categories, public.transactions, public.rules from anon;
grant select, insert, update, delete on public.categories, public.transactions, public.rules to authenticated;
