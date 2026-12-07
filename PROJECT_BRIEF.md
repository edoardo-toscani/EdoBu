# EdoBu — Project Brief

*Edoardo's budgeting app. v0.1 — 30 Nov 2026 · updated 1 Dec 2026 (phases A–H done)*

## 1. Why this exists

I'm starting to budget for the first time. I want to see **where my money goes**, start **saving a percentage** of what comes in, and be ready for when I get a job and live alone. I also want this to be a **portfolio project**: something built from scratch that I actually use every day.

This is **not a clone of any existing app**. Paid apps like Monarch are a reference for what good budgeting software can do, but EdoBu is designed around my own situation:

- **Irregular, small income** (family support for now, changing in amount; a salary later, not necessarily on the 1st)
- **Very few fixed costs** (phone, a subscription I split with my partner)
- **Shared costs:** I pay the full amount, the other person sends me their half. I want to see both the expense and the reimbursement.
- **One bank:** N26 (Italy). Almost no cash.
- **Beginner:** simple and clear beats feature-rich.

## 2. Who uses it

Just me, mostly on my **Android phone** (installed as an app), sometimes on a laptop. A public **demo version with fake data** will exist for the portfolio.

## 3. Scope

### Version 1 (done, milestones 1–7)
1. **Login** (email + password). Only I can see my data. Sign-ups are closed.
2. **Add a transaction fast:** amount, in/out, category, date (today by default), note; suggestions from history; **split** one payment across categories.
3. **Activity:** grouped by day, search across all time, filter by month and category; tap for the detail, edit, re-categorize or delete.
4. **N26 CSV import:** preview, duplicates skipped, auto-sorting (file label → rules → memory → Uncategorized).
5. **Categories, groups and rules:** editable categories with icons; my own spending **groups** (Essentials, Health & fitness, Leisure, Food out, Subscriptions, Travel, Shared & social); rules "description contains X → category Y", offered automatically when I re-sort.
6. **Dashboard** for a week, month or year: money in/out, what's left, savings rate, comparison at the same point of the previous period, by group, where it went, spending over the period, drill-downs.
7. **PWA:** installable on Android, fingerprint lock (per device).

### Built after v1 (phases A–H, Dec 2026)
- **A · Design:** "Midnight" look (see `DESIGN.md`), new EB icon.
- **B · Depth:** drill-downs everywhere, transaction detail, all-time search, smarter quick add.
- **C · Plan:** monthly budgets per group or category, savings-rate goal.
- **D · Insights:** subscriptions found automatically; an Insights tab with notes about each month.
- **E · Automatic N26 sync** (Enable Banking, PSD2, **read-only**): connect once, syncs when the app opens and 3× a day on the server; unsure payments (new shops, money to/from people) go to **To review** with one-tap sorting; reminder before N26's permission ends (max 180 days).
- **F · Charts:** expected income (e.g. a monthly family contribution that changes amount, or a salary on any day of the month), end-of-month forecast with "safe to spend per day", spending calendar, cash-flow diagram, Trends (6/12 months, per group and category), Month in Review.
- **G · Goals:** savings goals with optional date (fill automatically from the Savings category, or by hand), subscription price-change and new-subscription alerts.
- **H · Notifications:** phone push notifications, at most one per scheduled check (≈8:00, 13:00, 20:00), only when something is new: new payments / to review, budget 90% and over, bank access ending, month in review. Each kind can be turned off.

### Paybacks (Dec 2026)
- Money someone pays me back (family for a doctor's bill or groceries, my partner's half, a shop refund) is **linked** to the payment(s) it covers. The payment then counts only for what I really paid, in its own month and category, and the payback isn't counted as money in.
- To review suggests matches (same amount, half, most of one payment, or 2–3 related payments adding up); a one-tap link only when exactly one match fits. "Paybacks to link" lists the last 90 days' unlinked ones.

### Still to do / maybe later
- Milestone 9, portfolio polish (README with screenshots, fake-data demo, write-up), on hold for now.
- Maybe: CSV export, cleaner display of raw bank shop names (e.g. "AMAZON* BY0T12NS5").

### Explicitly out of scope
Investments, net worth, credit scores, bill pay, multiple users/households, moving money. These are things paid apps have that I don't need.

## 4. Tech stack

Chosen for being free, popular (good for a portfolio) and well supported by Claude Code.

| Part | Choice |
|---|---|
| Frontend | React 19 + TypeScript + Vite |
| Styling | Tailwind CSS v4, Heroicons (+ two Phosphor icons), Schibsted Grotesk font served by the app itself (`@fontsource`) |
| Charts | Recharts (lazy-loaded) + hand-drawn SVG (cash flow, calendar) |
| App on phone | PWA (installable, service worker for notifications only, caches nothing) |
| Database + login | Supabase (Postgres, Auth, RLS), **Frankfurt (EU)** |
| Server code | One Supabase Edge Function, `bank` (Deno): bank sync, scheduled jobs, push |
| Scheduling | `pg_cron` + `pg_net` inside Supabase, password in Supabase Vault |
| Bank data | Enable Banking (licensed EU account-information provider, free for personal use) |
| Push | Web Push with VAPID keys (`web-push` library, server only) |
| Hosting | Vercel (free tier, deploys `main` from GitHub) |
| Code | GitHub (public repo, no real data, no secrets) |

## 5. Data model

All tables have `user_id` and Row Level Security; cross-table references are composite `(id, user_id)` foreign keys, so a row can only point at my own rows. Schema: `supabase/migrations/0001…0014`, run by hand in the SQL Editor.

| Table | What it holds |
|---|---|
| `categories` | name, type (income / expense / reimbursement / transfer / held), icon, group |
| `spend_groups` | my spending groups and their colour slot |
| `transactions` | date, amount (positive) + direction, merchant, description, category, note, source (manual / csv / sync), `import_hash` (duplicates), `needs_review` |
| `transaction_splits` | parts of a split payment (must add up; enforced by `set_transaction_splits()`) |
| `rules` | match text → category |
| `budgets` | monthly limit for one group or one category |
| `user_settings` | savings-rate goal, hidden subscriptions, dismissed alerts, notification choices |
| `expected_income` | name, amount, day of month, from/until month, category |
| `savings_goals`, `goal_contributions` | goals and money added/taken out by hand |
| `bank_connections` | the N26 link: status, access end date, last sync, last error, balance; session details readable only by the server |
| `paybacks` | links from money paid back to the payment(s) it covers, with how much (saved through `set_paybacks()`, which checks nothing is paid back twice) |
| `push_subscriptions` | devices with notifications on |
| `notification_log` | what was sent (server only), so nothing is sent twice |

## 6. Security and privacy (non-negotiable)

- Row Level Security on every table; the logged-out (`anon`) role has no access to any table. Table access is granted explicitly (automatic API grants are off).
- Secret keys never go in the repo, the app or Vercel. They live only in **Supabase secrets**: the Enable Banking private key and app id, the VAPID private key. The scheduler's password lives in **Supabase Vault**.
- The server (`service_role`) gets only what it uses: read my setup, **add** transactions, manage bank connections, devices and the send log. No deleting transactions.
- The bank function checks my login on every request (or the scheduler's password for the timed sync), signs each bank request with a 5-minute token, and checks a one-time code when N26 sends me back.
- Bank sync is **read-only by design**: it never asks for payment permission. N26's permission can be withdrawn in the N26 app or with "Disconnect".
- Real bank exports never go in the repo: `private/` is gitignored, as are `.env` files and key files (`*.pem`, `*.key`).
- The website sends security headers (`vercel.json`): a Content Security Policy that only allows EdoBu itself and its Supabase project, no framing, no referrer. The app makes no requests to third parties (the font is self-hosted).
- The server only sends notifications to real browser push services, refuses calls without a login or the scheduler password, and never shows text from the address bar.
- Logging out turns notifications off on that device. The fingerprint lock is a convenience against someone picking up the phone, not a vault.
- If a sync fails, the reason is kept and shown on the Bank screen; after a day without a working sync, a notification says so. Whether N26's permission has ended is checked with Enable Banking, not guessed.
- Accounts used: GitHub and Gmail with 2-step verification; Enable Banking with an authenticator code in 1Password.
- The public demo uses generated fake data only.

## 7. Design

Full design guide: **`DESIGN.md`**. Summary:

- **Mobile-first.** Desktop is the same screens, wider (Home gets two columns).
- "Midnight": a premium, always-dark look taken from the EB icon.
- Bottom navigation: Home · Activity · **+ Add** · Plan · Insights. Everything else is in the slide-in menu (EB button, top left): Trends, Bank connection, To review, Import, Categories, Groups, Rules, Notifications, Fingerprint lock, Log out.
- Original design and name. Other apps are inspiration only.

## 8. Milestones

1. ✅ **Setup:** accounts, tools, empty app deployed live
2. ✅ **Auth + database:** login, tables + RLS
3. ✅ **Manual transactions**
4. ✅ **Categories + rules**
5. ✅ **CSV import** (tested on my real N26 export, locally only)
6. ✅ **Dashboard**
7. ✅ **PWA:** installed on my phone
8. 🔄 **Use it for 2–3 weeks**, write down what's missing (phases A–H were built in between)
9. ⏸ **Portfolio polish:** README with screenshots, demo with fake data, short write-up

## 9. Instructions for Claude Code

- I'm a **beginner with the technical side** (background: analytics, not software). Explain what each step does in plain language, and tell me exactly what to type or click when I need to do something outside the code (accounts, settings, keys).
- Work **one milestone at a time**. At the end of each, tell me how to test it.
- Ask before installing new dependencies or making big structural changes.
- Commit to Git after each working step with a clear message.
- Never put secrets or real financial data in code, commits or the repo.
- Keep the code simple and readable over clever; I want to understand and talk about it in interviews.

## 10. Running it (things that live outside the code)

- **Database changes:** write `supabase/migrations/00NN_*.sql` → I paste it in Supabase SQL Editor and save the query as "00NN Title" → then the app code that needs it is pushed. Never drop a column the live app still reads.
- **Bank function:** `supabase/functions/bank/index.ts` is deployed by pasting it in Supabase → Edge Functions → bank → Code → Deploy. "Enforce JWT verification" stays **off** (the code checks the login itself).
- **Every table the server uses needs an explicit `service_role` grant** (lesson from 0012).
- **N26 permission** lasts up to 180 days. Home and a notification remind me 14/3/1 days before; renew from Bank connection.
- **Scheduled sync:** jobs `edobu-sync-morning/-midday/-evening` (7:00/12:00/19:00 UTC). Check a run with `select status_code, content from net._http_response order by created desc limit 1;`
