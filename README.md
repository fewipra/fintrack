# FinTrack

Mobile-first personal finance app built with Next.js, TypeScript, Tailwind CSS,
Recharts, and Supabase Auth/PostgreSQL. UI text is English.

## Local development

    npm install
    npm run dev -- --hostname 0.0.0.0

Follow [SUPABASE_SETUP.md](SUPABASE_SETUP.md) to configure .env.local and apply
the migration to a new Supabase project. Only the Project URL and publishable
key belong in the app environment. No service-role key is used.

Open http://localhost:3000 on the laptop, or http://<laptop-ip>:3000 on a phone
on the same Wi-Fi. Cookies belong to each hostname: sign in once on a new
IP/origin, then the same account loads the same saved financial data.
Deployment is not required for local testing.

## Current behavior

- Three-page welcome carousel with swipe, keyboard, Next/Back, and login links.
- Real email/password registration/login and four-step persistent setup:
  financial cycle, accounts, categories/mapping, summary.
- Each user gets five zero-balance accounts and eight editable categories once.
  Deleting templates does not cause reseeding on later logins.
- Home shows period income, spending, remaining, category expenses, next debt,
  and recent transactions. Insights contains liquid/non-liquid assets, Total Net
  Worth, historical reports, and links to Personal Assets and Exit Plan.
- Personal Assets stores market and liquidation estimates without changing cash
  balances. Exit Plan is a saved, cash-only monthly simulation; eligible assets
  appear as separate potential liquidation coverage when its result is negative.
- Accounts, categories, debts, transactions, and setup persist per user.
  Category archives retain transaction history.
- Ledger posting/edit/delete, debt schedules, ownership checks, and retries run
  atomically in database RPCs. UI waits for server confirmation.
- Cookie session restoration with a fixed 30-day deadline from the Auth session
  creation. Refresh tokens do not extend it. Sign Out affects the current device.

The local test project has email confirmation disabled. Enable confirmation,
configure SMTP, and use HTTPS before public use. An internet connection is
required; this increment does not provide offline storage/sync.

## Structure

- src/components: presentation and forms.
- src/lib/auth.tsx and src/lib/supabase: Auth, cookies, server checks.
- src/lib/finance/store.tsx: asynchronous shared state.
- src/lib/finance/supabase-repository.ts: data access.
- src/lib/finance/calculations.ts: pure balances and reports.
- supabase/migrations: ordered database migrations.
- tests: PostgreSQL/RLS and calculation tests.

## Checks

    npm test
    npm run lint
    npm run build

Database tests execute the migration in PGlite with a simulated Auth schema and
controlled session ages. Live Auth/cookies require browser checks. The original
supabase_schema.sql is historical; do not apply it alongside the migration.
