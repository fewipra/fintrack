# FinTrack — local Supabase setup

## 1. Create a new project

In https://supabase.com/dashboard, choose **New project** under a Free organization.
Name it **FinTrack**, choose a nearby region, and store the database password privately.
The app uses Supabase Auth and PostgreSQL; Next.js can still run on your laptop.

## 2. Configure local environment

Copy the Project URL and **publishable** key from the Connect panel / API settings.
Create .env.local in this project directory:

    NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME

Do not use a secret/service-role key here. The app rejects those keys.
This file is ignored by Git. Restart next dev if environment changes are not picked up.

## 3. Apply the current migration

For a NEW, empty project, open **SQL Editor → New query** and run each file in
supabase/migrations in filename order. Start with:

    supabase/migrations/202611090001_fintrack.sql

Then run:

    supabase/migrations/202611190001_assets_exit_plan.sql
    supabase/migrations/202611190002_preferences_debt_hierarchy.sql
    supabase/migrations/202611200001_debt_coa_hierarchy.sql
    supabase/migrations/202611220001_guided_onboarding.sql

Do not run the old supabase_schema.sql; it is the historical design baseline.
If the original 202611090001 migration is already present in your FinTrack project,
run the new `202611190001_assets_exit_plan.sql`, `202611190002_preferences_debt_hierarchy.sql`,
`202611200001_debt_coa_hierarchy.sql`, and `202611220001_guided_onboarding.sql` migrations once, in that order.
The migration creates owner-scoped tables, RLS, the 30-day session guard, workspace
bootstrap and atomic mutation RPCs. Templates are created only after a real login.
If SQL Editor reports an error, retain the error; do not reset/delete the project as a workaround.

## 4. Authentication for local testing

In **Authentication → Providers / Sign In → Email**, enable email/password and turn
**Confirm email** OFF for this non-production project. Auth still validates real passwords.
Enable **Require current password when updating** in the Email provider settings.
The password form sends current_password; Auth only enforces it when this setting
is enabled. See [Supabase password security](https://supabase.com/docs/guides/auth/password-security#require-current-password-when-changing-password).
Before accepting public signups, enable email confirmation and configure custom SMTP.

Set the Auth Site URL to http://localhost:3000 for laptop testing. Add the actual LAN origin,
for example http://192.168.0.101:3000, to allowed redirect URLs when testing email flows on a phone.
Use the app from the same address each time; browser cookies are host-specific.
No callback is necessary for the current email/password flow with confirmation disabled.

## 5. Run and verify

    npm install
    npm run dev -- --hostname 0.0.0.0

Open http://localhost:3000 on the laptop or http://<laptop-ip>:3000 on the same Wi-Fi.
New visitors see a three-page carousel. Registering creates one private workspace and opens
the four-step setup: cycle → accounts → categories → summary.

Use an email you control for an Auth account. The template has five accounts and eight editable
categories, with opening balances at zero. Refresh should restore session and wizard progress.
A second user must see their own workspace.

The browser keeps Auth in cookies. RLS/RPC guards independently check that the matching Auth
session is less than 30 days old; token refresh does not reset that deadline.
Sign Out ends the current device session. Financial data stays in PostgreSQL.
Development HTTP is supported; production must use HTTPS.

## Verification boundaries

npm test runs the actual migration in PGlite with a simulated Auth schema. It verifies RLS,
ownership, atomic posting/edit/delete, schedules, idempotent retries, and session expiry.
It does not substitute for live Supabase Auth, mobile cookies or cross-device testing.

Run npm run lint and npm run build before handoff.
Missing configuration shows **Supabase setup required**, without a mock-login fallback.

## Debt chart of accounts

The last migration turns debt into a three-level, server-enforced structure:

    Debt → Debt type (for example, Credit Card) → individual bill (for example, BCA Visa)

Only the individual bill account receives ledger entries. The `Debt` root and each debt-type
account are calculated display groups; the mutation API rejects posting, editing, or deleting them.
Existing individual debt accounts are re-parented without changing their opening balance, ledger,
payments, or schedule history.

## Guided onboarding

The latest migration adds server-backed setup progress, the quick-tour state, and dismissed
contextual tips. Run it before testing new-user setup or the product tour. It does not send
existing users back through setup; completed workspaces remain completed.

## Annual Financial Plans and debt schedules

Apply `supabase/migrations/202611280001_annual_plans_debt_schedule.sql` after the pay-cycle
adjustments migration and before deploying the updated client. It migrates the existing salary
and recurring bills to their original nominal pay year and preserves explicit cycle overrides.
The debt editor uses the new atomic schedule RPC. Existing payments remain in the ledger.
