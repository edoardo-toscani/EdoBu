-- EdoBu: what the server may do during the scheduled sync (Phase H fix)
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Name the saved query: 0012 Server permissions
--
-- The scheduled sync runs on Supabase's server with its own account
-- ("service_role"), not as me. This project doesn't grant table access
-- automatically, so the server needs these explicitly. Only what it uses:
-- reading my setup, and adding new bank payments. No deleting, no changing
-- existing transactions.

grant select, insert on public.transactions to service_role;     -- spot duplicates, save new N26 payments
grant select on public.transaction_splits to service_role;       -- split payments count per part for budgets
grant select on public.categories to service_role;               -- sorting and budgets
grant select on public.rules to service_role;                    -- sorting
grant select on public.budgets to service_role;                  -- budget warnings
grant select on public.spend_groups to service_role;             -- budget names
grant select on public.user_settings to service_role;            -- which notifications I want

-- Check: should list the 7 tables above with their permissions for service_role
select table_name, string_agg(privilege_type, ', ' order by privilege_type) as allowed
from information_schema.role_table_grants
where grantee = 'service_role'
  and table_schema = 'public'
  and table_name in ('transactions', 'transaction_splits', 'categories', 'rules', 'budgets', 'spend_groups', 'user_settings')
group by table_name
order by table_name;
