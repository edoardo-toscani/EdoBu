# EdoBu

A personal budgeting app built around my own situation: small irregular income, shared costs, one bank (N26). Mobile-first, installable on Android as a PWA. Built from scratch as a learning and portfolio project.

**Live:** https://edo-bu.vercel.app (private: only my account can log in)

**Stack:** React · TypeScript · Vite · Tailwind CSS · Recharts · Supabase (Postgres, Auth, Edge Functions, pg_cron) · Vercel

## What it does

- **Automatic N26 sync** through Enable Banking (EU open banking, read-only): payments arrive and are sorted on their own; unsure ones go to a one-tap "To review" list.
- **Dashboard** for a week, month or year: what's left (counting income still expected), savings rate, comparison with the same point last period, end-of-month forecast with a safe daily amount, groups, cash-flow diagram, spending calendar.
- **Plan:** expected income, savings goals, monthly budgets, savings-rate goal, subscriptions found automatically (with price-change alerts).
- **Insights, Trends and Month in Review:** notes about each month, 6/12-month trends per group and category, a swipeable monthly recap.
- **Transactions:** fast quick add, split payments, rules, CSV import with duplicate detection.
- **Phone notifications** (at most one per check, only when something's new) and a fingerprint lock.

## How it's kept safe

- Row Level Security on every table; nothing is readable without logging in.
- Secrets (bank key, push key) live only in Supabase's secret storage, never in this repo or the app.
- The bank connection is read-only by design and can be withdrawn at any time.
- Real bank data never enters the repo (`private/` and `.env` are gitignored).

## Run it locally

```
npm install
npm run dev
```

Then open http://localhost:5173. It needs a `.env` file with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (see `.env.example`).

## More

- `PROJECT_BRIEF.md`: scope, data model, security rules, how things are deployed
- `DESIGN.md`: the design guide ("Midnight")
- `supabase/migrations/`: the database, step by step
- `supabase/functions/bank/`: the server code (bank sync, schedule, notifications)

Status: all phases up to notifications are live; portfolio polish (screenshots, fake-data demo) is still to come.
