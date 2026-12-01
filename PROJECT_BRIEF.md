# EdoBu — Project Brief

*Edoardo's budgeting app. Draft v0.1 — 30 Nov 2026*

## 1. Why this exists

I'm starting to budget for the first time. I want to see **where my money goes**, start **saving a percentage** of what comes in, and be ready for when I get a job and live alone. I also want this to be a **portfolio project**: something built from scratch that I actually use every day.

This is **not a clone of any existing app**. Paid apps like Monarch are a reference for what good budgeting software can do, but EdoBu is designed around my own situation:

- **Irregular, small income** (currently ~€600/month, dropping to ~€300 from January; will change again when I get a job)
- **Very few fixed costs** (phone, a subscription I split with my girlfriend)
- **Shared costs:** I pay the full amount, she sends me her half. I want to see both the expense and the reimbursement.
- **One bank:** N26 (Italy). Almost no cash.
- **Beginner:** simple and clear beats feature-rich.

## 2. Who uses it

Just me, mostly on my **Android phone**, sometimes on a laptop. A public **demo version with fake data** will exist for the portfolio.

## 3. Version 1 — scope

Keep v1 small. Use it for 2–3 weeks before building more.

### Must have
1. **Login** (email). Only I can see my data.
2. **Add a transaction fast:** amount, income/expense, category, date (defaults to today), optional note. Target: under 10 seconds on the phone.
3. **Transaction list:** grouped by day, searchable, filter by month and category. Tap to edit, re-categorize or delete.
4. **N26 CSV import:**
   - Upload the CSV exported from N26
   - Preview before saving
   - Automatically skip duplicates (same transaction imported twice)
   - Auto-categorize using my rules (see 5); anything unmatched goes to "Uncategorized" for me to sort
5. **Categories and rules:**
   - I can create, rename, recolor and delete categories
   - Category types: **Income**, **Expense**, **Reimbursement** (money paid back to me, e.g. my girlfriend's half), **Savings/Transfer** (moving money between my own accounts; not counted as spending), **Held for others** (money I collect or pass on for a group, e.g. a fantasy league pot; not counted as income or spending)
   - Rules: "if the description contains X → category Y" (e.g. "Esselunga" → Groceries). When I re-categorize a transaction, offer to create a rule from it.
6. **Dashboard (home screen), for the selected month:**
   - Money in, money out, net (in − out)
   - Savings rate (net ÷ income)
   - Spending by category (chart + list)
   - Daily/weekly spending over the month
   - Comparison with last month

### Starting categories
Based on my real N26 transactions (May–Oct 2026, ~330 transactions, in `private/transactions_2026-05_to_10.csv`; use it as test data for the CSV import).

**Expense:** Rent (none now, needed when I live alone) · Food delivery · Groceries · Eating out · Going out & fun · Gaming · Subscriptions · Transport · Travel · Sport · Shopping · Health · Personal care · Other
**Shared / settle-ups:** Shared with girlfriend · Friends (paid back)
**Income:** Family support · Sales · Other income
**Reimbursement:** Shared with girlfriend (received) · Refunds
**Held for others (not my money):** Fantasy league fees, i.e. money I collect as organizer. Must NOT count as income or spending.

Starting rules (description contains → category):
UBER *EATS, Glovo → Food delivery · Supermarkt Verboom, Albert Heijn, COOP → Groceries · GOOGLE*GOOGLE PLAY, STEAMGAMES, Driffle → Gaming · ILIAD, OPENAI, ANTHROPIC, Swapfiets → Subscriptions · NLOV…, CLESS TICKET ATM MILAN, TRENORD, TRENITALIA, FLIX → Transport

### Not in v1 (later)
- **v2:** Automatic daily N26 sync (Enable Banking, PSD2, read-only) via a scheduled serverless function
- **v3:** Monthly budgets per category, savings goals, automatic "save X% of income" target, recurring transactions
- Maybe: notifications, multiple currencies, export to CSV, sharing with someone

### Explicitly out of scope
Investments, net worth, credit scores, bill pay, multiple users/households. These are things paid apps have that I don't need.

## 4. Tech stack

Chosen for being free, popular (good for a portfolio) and well supported by Claude Code.

| Part | Choice |
|---|---|
| Frontend | React + TypeScript + Vite |
| Styling | Tailwind CSS |
| Charts | Recharts |
| App on phone | PWA (installable on Android home screen, full screen) |
| Database + login | Supabase (Postgres, Auth), **EU region** |
| Hosting | Vercel (free tier, deploys from GitHub) |
| Code | GitHub (public repo, no real data) |

## 5. Data model (starting point)

- **categories:** id, user_id, name, type (income / expense / reimbursement / transfer / held), color, icon
- **transactions:** id, user_id, date, amount (positive number), direction (in / out), description, merchant, category_id, note, source (manual / csv / sync), import_hash (for duplicate detection), created_at
- **rules:** id, user_id, match_text, category_id, priority

Every table has `user_id` and **Row Level Security** so a user can only ever read/write their own rows.

## 6. Security and privacy (non-negotiable)

- Row Level Security on every table from day one
- Secret keys live only in `.env` / Vercel environment variables; `.env` is in `.gitignore` and never committed
- Real bank exports (CSV/PDF) never go in the repo: keep them in a `private/` folder that is gitignored
- The public demo uses generated fake data only
- Bank sync (v2) is read-only by design

## 7. Design

Full design guide: **`DESIGN.md`** (concept, colours, chart rules, type, layout, writing). Summary:

- **Mobile-first.** Design for a phone screen; desktop is the same screens, wider.
- "Midnight" (chosen Dec 2026): a premium, always-dark look taken from the EB icon. Cards with depth, one hue per spending group, category icons, clear numbers.
- Bottom navigation: Home · Transactions · **+ Add** · Import · Settings
- Original design and name. Use other apps as inspiration only; don't copy their layouts, text or branding.

## 8. Milestones

1. **Setup:** accounts (GitHub, Supabase, Vercel), tools (Node.js, Git, Claude Code), empty app deployed live
2. **Auth + database:** login works, tables + RLS created
3. **Manual transactions:** add, list, edit, delete
4. **Categories + rules**
5. **CSV import** (tested on my real N26 export)
6. **Dashboard**
7. **PWA:** install on phone
8. **Use it for 2–3 weeks**, write down what's missing
9. **Portfolio polish:** README with screenshots, demo with fake data, short write-up

## 9. Instructions for Claude Code

- I'm a **beginner with the technical side** (background: analytics, not software). Explain what each step does in plain language, and tell me exactly what to type or click when I need to do something outside the code (accounts, settings, keys).
- Work **one milestone at a time**. At the end of each, tell me how to test it.
- Ask before installing new dependencies or making big structural changes.
- Commit to Git after each working step with a clear message.
- Never put secrets or real financial data in code, commits or the repo.
- Keep the code simple and readable over clever; I want to understand and talk about it in interviews.
