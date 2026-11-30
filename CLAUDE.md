# EdoBu

Read `PROJECT_BRIEF.md` and `DESIGN.md` before doing anything. The brief is the source of truth for scope, stack, security rules and how to work with me (section 9). The design guide is the source of truth for how the app looks and reads.

## About me and my setup
- Beginner with the technical side (background: marketing & data analytics). Explain each step in plain language; tell me exactly what to click or type outside the code.
- Windows PC. Node.js (LTS) and Git for Windows are installed.
- Accounts already created (all free):
  - GitHub: `edoardo-toscani` (formerly `edofanta-dot`; check which one is active)
  - Supabase: signed up with GitHub. No project created yet; when creating it, choose an EU region.
  - Vercel: signed up with Google (team `edo-bu`). GitHub is not connected yet; connect it at the deploy step.

## Rules
- `private/` holds my real bank data. Never commit it, never copy real data into code, tests or the public demo. Use it only locally to test the CSV import.
- Never commit secrets. Keys go in `.env` (gitignored).
- Work one milestone at a time; tell me how to test it at the end of each.
- After building or changing a screen, take a screenshot and check it against `DESIGN.md`.
