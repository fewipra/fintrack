# FinTrack — Database Design

Current implementation: ordered files in supabase/migrations/, including the
personal assets, Exit Plan, persisted appearance preferences, and Debt account hierarchy increments on 19 November 2026. Apply migrations in
filename order. Root supabase_schema.sql is historical, not a second migration.

## Ownership and access

All rows belong to an Auth user. Templates are private copies, including default
categories. Composite foreign keys on (id, user_id) prevent cross-user references.
RLS restricts reads to the owner with an active application session. Direct writes
are revoked except profile display-name updates; financial writes use RPCs.

private.session_valid checks the verified JWT session_id against auth.sessions:
the session must belong to auth.uid and be less than 30 days old. Server checks,
table RLS, and RPCs use this guard. Cookie age alone is not authorization. Refresh
tokens retain the original session deadline; Sign Out ends the current session.

## Tables

| Table | Stored data |
|---|---|
| profiles | Auth ID, name, seed marker, onboarding step/completion |
| finance_settings | Calendar/pay cycle, payday, timezone, configured flag |
| accounts | Owner UUID, asset/liability type, subtype, optional template role, opening balance, icon/color, order |
| categories | Owner UUID, name/type/icon/color/order, archive/default flags, account mappings |
| debts | Liability account, provider/type, optional next payment/monthly amount, schedule anchor/baseline |
| financial_transactions | Positive amount, date, type, category/debt, investment activity, source/destination, note |
| transaction_entries | Owner, transaction, account, signed rupiah movement |
| operation_requests | Owner/request UUID, action, payload, confirmed result for retry deduplication |
| personal_assets | Vehicle/gadget/other, market value, liquidation value, eligibility, active/disposed status |
| exit_plans | One saved plan per owner: starting month, timeline length, default Last Salary |
| exit_plan_accounts | Selected live asset accounts for the owner’s Exit Plan |
| exit_plan_funds | Flexible opening balance and recurring monthly source estimates |
| exit_plan_salary_overrides | Per-month Last Salary overrides |

IDs are database UUIDs; mappings use saved IDs. account_balances is a
security-invoker view, not a mutable stored current balance.

## Ledger and reports

Balance = opening_balance + sum(signed_amount). Positive asset entries increase
funds; positive liability entries increase outstanding debt.

| Operation | Header | Entries |
|---|---|---|
| Income | income | Destination asset +amount |
| Cash/bank expense | expense | Source asset −amount |
| Credit purchase | expense | Liability +amount, related debt when present |
| Asset transfer | transfer | Source −amount; destination +amount |
| Debt payment | transfer with debt_id | Source asset −amount; liability −amount |
| Investment buy | investment/buy | Funding −amount; investment +amount |
| Sell/redemption | investment/sell or redemption | Investment −amount; cash/bank +amount |

Income/expense reports count header types. Home spending includes expenses, debt
payments, and investment buys, excluding ordinary transfers and sell/redemption.
Remaining = income − spending. Total Net Worth = financial asset balances + active
personal-asset market values − liabilities. Insights separately groups liquid and
non-liquid assets; only eligible assets’ conservative liquidation values are used
as a separate coverage figure in Exit Plan.

Historical balances include opening balances and ledger entries through the end
date. Opening balances have no effective date; correcting them also affects
historical snapshots. Category edits never rewrite transaction types or entries.
Used categories are archived on delete; unused ones are permanently deleted.
Accounts/debts with transaction history cannot be deleted. Debt-linked accounts
are managed through Debt.

## Atomic operations and retries

bootstrap_fintrack uses a per-user transaction lock and seed marker to create
five zero-balance accounts and eight categories exactly once. Saved onboarding
steps resume without duplicating templates.

fintrack_mutate covers ledger CRUD, payments, settings, and onboarding.
fintrack_assets_mutate covers personal asset CRUD and the single saved Exit Plan.
Both validate
ownership and domain constraints; header, entries, and schedule commit together.
Exceptions roll back all effects. A per-user advisory lock serializes financial
writes and protects concurrent payments from overpayment.

Clients send a request UUID. Repeating the same UUID/payload returns its confirmed
result; using a different payload is rejected. The repository retains an
unconfirmed UUID for retries after a lost response.

Debt schedules use a stored anchor and payment count with month-end clamping.
Edit does not advance twice; deleting a payment reverses its count. Manual next
payment edits reset the anchor/baseline. Paid-off debt retains history and is
excluded from Home's active preview.

## Current scope

The approved UI no longer requires manual budget envelopes. Category expense
totals derive directly from transactions. Legacy budget/reallocation and separate
investment-holding tables are not created; investment metadata lives on headers.

Supabase Auth manages email/password. The app uses public keys with RLS, no
service-role key, localStorage, or offline database. Login, refresh, foreground
activation, and successful mutations reload server data.
See SUPABASE_SETUP.md for setup and verification boundaries.
