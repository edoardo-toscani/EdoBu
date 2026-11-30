-- EdoBu: spending groups (milestone 6)
-- Each expense category can belong to a bigger group:
--   needs = things I have to pay for to live (groceries, transport, health…)
--   fun   = pleasure purchases, nice but optional (gaming, eating out…)
--   fixed = recurring every month (subscriptions, rent)
-- Categories that aren't spending (income, paybacks, savings, held) have no group.
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0003 Spending groups

alter table public.categories
  add column spend_group text check (spend_group in ('needs', 'fun', 'fixed'));

-- Defaults for the starting categories (changeable later in Settings -> Categories)
update public.categories set spend_group = 'needs'
  where type = 'expense' and name in ('Groceries', 'Transport', 'Health', 'Personal care');

update public.categories set spend_group = 'fun'
  where type = 'expense' and name in ('Gaming', 'Food delivery', 'Eating out', 'Going out & fun',
                                      'Travel', 'Shopping', 'Sport', 'Gifts');

update public.categories set spend_group = 'fixed'
  where type = 'expense' and name in ('Subscriptions', 'Rent');

-- Shows how many categories ended up in each group
select coalesce(spend_group, '(none)') as spend_group, count(*) as categories
from public.categories group by 1 order by 1;
