-- EdoBu: add the starting rules from PROJECT_BRIEF.md to accounts that already
-- have their starting categories (milestone 4). New accounts get these rules
-- automatically from the app (src/lib/rules.ts); this is for the existing one.
--
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run twice: it skips rules that already exist.

insert into public.rules (user_id, match_text, category_id)
select c.user_id, r.match_text, c.id
from public.categories c
join (values
  ('UBER *EATS',             'Food delivery'),
  ('Glovo',                  'Food delivery'),
  ('Supermarkt Verboom',     'Groceries'),
  ('Albert Heijn',           'Groceries'),
  ('COOP',                   'Groceries'),
  ('GOOGLE*GOOGLE PLAY',     'Gaming'),
  ('STEAMGAMES',             'Gaming'),
  ('Driffle',                'Gaming'),
  ('ILIAD',                  'Subscriptions'),
  ('OPENAI',                 'Subscriptions'),
  ('ANTHROPIC',              'Subscriptions'),
  ('Swapfiets',              'Subscriptions'),
  ('NLOV',                   'Transport'),
  ('CLESS TICKET ATM MILAN', 'Transport'),
  ('TRENORD',                'Transport'),
  ('TRENITALIA',             'Transport'),
  ('FLIX',                   'Transport')
) as r (match_text, category_name)
  on c.name = r.category_name and c.type = 'expense'
where not exists (
  select 1 from public.rules existing
  where existing.user_id = c.user_id and existing.match_text = r.match_text
);

-- Shows how many rules each account now has (should be 17).
select user_id, count(*) as rules from public.rules group by user_id;
