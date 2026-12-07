-- EdoBu: paybacks (Dec 2026)
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0014 Paybacks
--
-- Money someone pays me back (dad for a doctor's bill, my partner's half of a shared
-- cost, a shop's refund) is linked to the payment(s) it covers. Then:
--   - the payment counts only for what I really paid (its amount minus what came back),
--     in its own month and category
--   - the payback itself is not counted as money in
-- One payback can cover several payments, and a payment can be paid back in parts.

create table public.paybacks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  refund_id  uuid not null,                              -- the money that came in
  expense_id uuid not null,                              -- the payment it pays back
  amount     numeric(12, 2) not null check (amount > 0), -- how much of the payment it covers
  created_at timestamptz not null default now(),
  unique (refund_id, expense_id),
  check (refund_id <> expense_id),
  -- both must be MY transactions; deleting either removes the link
  constraint paybacks_refund_fk foreign key (refund_id, user_id) references public.transactions (id, user_id) on delete cascade,
  constraint paybacks_expense_fk foreign key (expense_id, user_id) references public.transactions (id, user_id) on delete cascade
);

create index paybacks_refund_idx on public.paybacks (refund_id);
create index paybacks_expense_idx on public.paybacks (expense_id);

alter table public.paybacks enable row level security;

create policy "Own paybacks only" on public.paybacks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.paybacks from anon;
grant select, insert, delete on public.paybacks to authenticated;
grant select on public.paybacks to service_role; -- budget warnings count what was paid back

-- ---------------------------------------------------------------------------
-- Saving the links of one payback, all checked together:
--   p_links = [{"expense_id": "...", "amount": 45.00}, ...]   (empty = unlink)
-- The payback must be money in, each payment money out, the links can't add up to
-- more than the payback, and a payment can't be paid back more than it cost.
-- Runs with my own rights (Row Level Security applies), so only my rows are visible.
-- ---------------------------------------------------------------------------
create function public.set_paybacks(p_refund_id uuid, p_links jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  refund_amount numeric;
  refund_direction text;
  links_total numeric;
  link record;
  expense_amount numeric;
  expense_direction text;
  already numeric;
begin
  select amount, direction into refund_amount, refund_direction from transactions where id = p_refund_id;
  if refund_amount is null then
    raise exception 'Payback not found';
  end if;
  if refund_direction <> 'in' then
    raise exception 'A payback has to be money in';
  end if;

  delete from paybacks where refund_id = p_refund_id;
  if p_links is null or jsonb_array_length(p_links) = 0 then
    return; -- unlinked
  end if;

  select coalesce(sum((l ->> 'amount')::numeric), 0) into links_total from jsonb_array_elements(p_links) as l;
  if links_total > refund_amount then
    raise exception 'The links add up to % but the payback is only %', links_total, refund_amount;
  end if;

  for link in select (l ->> 'expense_id')::uuid as expense_id, (l ->> 'amount')::numeric as amount
              from jsonb_array_elements(p_links) as l loop
    select amount, direction into expense_amount, expense_direction from transactions where id = link.expense_id;
    if expense_amount is null or expense_direction <> 'out' then
      raise exception 'Only payments (money out) can be paid back';
    end if;
    select coalesce(sum(amount), 0) into already from paybacks where expense_id = link.expense_id;
    if already + link.amount > expense_amount then
      raise exception 'That payment is already paid back (% of %)', already, expense_amount;
    end if;
    insert into paybacks (refund_id, expense_id, amount) values (p_refund_id, link.expense_id, link.amount);
  end loop;

  -- linked = sorted: it leaves "To review"
  update transactions set needs_review = false where id = p_refund_id;
end;
$$;

revoke all on function public.set_paybacks(uuid, jsonb) from public, anon;
grant execute on function public.set_paybacks(uuid, jsonb) to authenticated;

-- Check: one row, "paybacks | true" (Row Level Security on)
select c.relname as table_name, c.relrowsecurity as rls_on
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'paybacks';
