# EdoBu

Read `PROJECT_BRIEF.md` and `DESIGN.md` before doing anything. The brief is the source of truth for scope, stack, security rules and how to work with me (section 9). The design guide is the source of truth for how the app looks and reads.

## About me and my setup
- Beginner with the technical side (background: marketing & data analytics). Explain each step in plain language; tell me exactly what to click or type outside the code.
- Windows PC. Node.js (LTS) and Git for Windows are installed.
- Accounts (all free, all set up):
  - GitHub: `edoardo-toscani`, repo `EdoBu` (public), 2-step verification on.
  - Supabase: project `edobu` in Frankfurt (EU). Database changes are run by hand in the SQL Editor; the `bank` Edge Function is deployed by pasting its code in the dashboard.
  - Vercel: team `edo-bu`, deploys `main` automatically to https://edo-bu.vercel.app.
  - Enable Banking: app "EdoBu" (production, restricted to my own N26 Italy account), read-only.

## Rules
- `private/` holds my real bank data. Never commit it, never copy real data into code, tests or the public demo. Use it only locally to test the CSV import.
- Never commit secrets. App config goes in `.env` (gitignored); server keys (bank, push) only in Supabase secrets, pasted by me, never shown in chat.
- New tables need explicit grants (automatic API grants are off), including `service_role` when the server uses them.
- Work one milestone at a time; tell me how to test it at the end of each.
- After building or changing a screen, take a screenshot and check it against `DESIGN.md`.
