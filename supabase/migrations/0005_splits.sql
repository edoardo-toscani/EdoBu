-- EdoBu: split one transaction across several categories (e.g. one Amazon order:
-- €30 Gifts + €45 Gaming + €9,49 Essentials). Also removes an unused old column.
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0005 Splits

-- ---------------------------------------------------------------------------
-- Splits table: the parts of a transaction
-- ---------------------------------------------------------------------------
-- lets the splits table check that a transaction belongs to the same user
alter table public.transactions add constraint transactions_id_user_key unique (id, user_id);

create table public.transaction_splits (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid not null,
  category_id    uuid,                                    -- null = this part isn't sorted yet
  amount         numeric(12, 2) not null check (amount > 0),
  note           text,
  created_at     timestamptz not null default now(),
  -- deleting the transaction deletes its parts
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete cascade,
  -- deleting a category leaves the part in place, unsorted
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id)
);

create index transaction_splits_transaction_idx on public.transaction_splits (transaction_id);

alter table public.transaction_splits enable row level security;

create policy "Own splits only" on public.transaction_splits
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.transaction_splits from anon;
grant select, insert, update, delete on public.transaction_splits to authenticated;

-- ---------------------------------------------------------------------------
-- Saving the parts in one go: replaces a transaction's parts, and refuses if
-- they don't add up to the transaction's amount. Either everything is saved
-- or nothing changes. An empty list removes the split.
-- Runs with the caller's rights ("security invoker"), so Row Level Security
-- still only lets me touch my own transactions.
-- ---------------------------------------------------------------------------
create function public.set_transaction_splits(p_transaction_id uuid, p_splits jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  transaction_amount numeric;
  parts_total numeric;
begin
  select amount into transaction_amount from transactions where id = p_transaction_id;
  if transaction_amount is null then
    raise exception 'Transaction not found';
  end if;

  delete from transaction_splits where transaction_id = p_transaction_id;
  if p_splits is null or jsonb_array_length(p_splits) = 0 then
    return; -- split removed
  end if;

  select coalesce(sum((part ->> 'amount')::numeric), 0) into parts_total
  from jsonb_array_elements(p_splits) as part;
  if parts_total <> transaction_amount then
    raise exception 'The parts add up to % but the transaction is %', parts_total, transaction_amount;
  end if;

  insert into transaction_splits (transaction_id, category_id, amount, note)
  select p_transaction_id,
         nullif(part ->> 'category_id', '')::uuid,
         (part ->> 'amount')::numeric,
         nullif(part ->> 'note', '')
  from jsonb_array_elements(p_splits) as part;

  -- the parts carry the categories now
  update transactions set category_id = null where id = p_transaction_id;
end;
$$;

revoke all on function public.set_transaction_splits(uuid, jsonb) from public, anon;
grant execute on function public.set_transaction_splits(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Clean-up: the old fixed Needs/Fun/Fixed field, replaced by editable groups in 0004
-- ---------------------------------------------------------------------------
alter table public.categories drop column spend_group;

-- Should show one row: transaction_splits
select table_name from information_schema.tables
where table_schema = 'public' and table_name = 'transaction_splits';
