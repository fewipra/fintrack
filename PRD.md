# FinTrack — Product Requirements Document

**Version:** 1.3 (approved implementation updates, 19 November 2026)  
**Status:** Product baseline for implementation  
**Product:** Personal finance tracker  
**Primary platform:** Responsive web app (mobile-first)

## Current approved scope

Display refinement (16 November 2026): all rupiah amounts show full integer values
with dotted thousands separators, without M/K abbreviations. Transaction descriptions
use the existing persisted note field, support multiple lines, and appear prominently
alongside category/type, account, date and full amount in Home/Activity. Description
remains optional; historical records without notes retain their category/type label.

This section supersedes conflicting V1 baseline sections below and records the
subsequent product decisions approved during development.

- UI is English; welcome remains dark emerald, application surfaces are light.
- Public entry is a user-controlled three-page carousel: monthly overview;
  transactions/accounts/categories/debt; Insights. Next/Back, indicators, mobile
  swipe, keyboard navigation, and login links are available. Get Started opens
  registration. Active sessions open Dashboard or unfinished setup.
- Real Supabase email/password Auth replaces mock login. The app enforces a fixed
  30-day Auth-session lifetime through server checks and database RLS/RPCs.
  Confirmation is disabled only for local testing; public use requires email
  verification, SMTP, and HTTPS. No deployment is needed for LAN testing.
- Setup saves each step: calendar/pay cycle; five zero-balance editable template
  accounts; eight editable categories/mappings; summary/Finish. Refresh resumes
  the saved step. Templates are created once per user. No demo data is imported.
- Home focuses on active-period Income, Total Spending, Remaining, quick actions,
  category expense amounts, next active debt, and four latest transactions.
  Spending includes expenses, debt payments, and investment buys; internal asset
  transfers and investment sell/redemption are excluded. Remaining is income
  minus spending. Net Worth and account previews are not part of Home.
- Cycle mode is Calendar Month or Pay Cycle with payday 1–28. Weekend payday moves
  to the preceding Friday; a cycle ends the day before the next adjusted start.
- Activity groups Monday–Sunday, with search/type/category filters, edit/delete,
  and a direct Debt filter. Debt payments remain transfers in the ledger but are
  separate from ordinary transfers in display filters.
- Manual envelope allocation is no longer required. Category expense lists show
  nominal amounts directly from transactions, without percentage labels.
- Mobile primary navigation is Home, Activity, Add, Debt, Insights. Accounts is
  available through Settings; desktop also offers Accounts in the sidebar.
- Debt CRUD groups individual obligations by type. Optional next payment and
  monthly payment are metadata. Payments reduce asset and liability equally,
  are not expenses, and use the same posting service from Add and Debt. Editing
  an opening amount rebases outstanding without rewriting payment history.
- Insights supports All time/month filters, net worth, period net change,
  income/expense, debt snapshots, and charts. It separates Liquid Assets,
  Non-liquid Assets, and Total Net Worth. Total Net Worth is financial-account
  assets plus active personal-asset market values minus debt; period net change
  is income minus total spending.
- Personal Assets tracks active or no-longer-owned vehicles, gadgets, and other
  belongings. Each has a current market value, optional conservative liquidation
  value, and an explicit liquidation eligibility flag. These values do not post
  ledger entries or change account balances.
- Exit Plan is a standalone simulation reached from Insights. It compares a
  working position with an exit-in-that-month position using live selected
  account balances, flexible opening/recurring funds, Last Salary estimates,
  and debt schedules. A negative cash result remains visible as-is; eligible
  personal assets appear only as separate potential liquidation coverage.
- Settings groups Profile, Finance (Cycle, Accounts, Categories & Mapping),
  Security (Password), and Sign Out, each form on its own page. All categories
  can be edited/deleted; used categories archive and can be restored. Accounts
  with transaction history and debt-linked accounts cannot be deleted directly.
- Supabase persists each user's profile, setup, settings, accounts, categories,
  debts, transactions, and ledger. RLS and owned references isolate users.
  Financial mutations are atomic RPCs. Forms await confirmed writes, retain input
  on failure, and protect retries from duplicate posting. No offline sync yet.

The current database is defined by the ordered files in supabase/migrations/;
DATABASE_DESIGN.md and ERD.mmd describe that implementation. The sections below
retain the original product baseline for context where not superseded above.

## 1. Product overview

FinTrack helps an individual record income and expenses, understand where money is held, plan spending, manage debt, and track investments. The product prioritizes fast daily entry and clear financial balances over complex accounting features.

### Product principles
- Fast, low-friction transaction entry.
- Account answers **where the money is held**; category answers **what the money is used for**.
- Internal transfers are not income or expenses.
- Investment movements are not consumption expenses.
- The ledger is the source of truth for account balances.
- Budgeting follows the user's salary cycle, with weekly guidance inside that cycle.

## 2. Target and platform

- Single-person personal finance use per authenticated account in V1; the data model is user-scoped and supports multiple users.
- Online-only V1. No offline database or IndexedDB requirement.
- Mobile-first responsive layout; desktop is supported.
- Future iOS packaging may use Capacitor. Keep business logic and data access separate from UI so the web app can be packaged without rewriting the product.

## 3. Technology stack

| Layer | Technology |
|---|---|
| Web framework | Next.js |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Backend / database | Supabase Auth + PostgreSQL |
| Charts | Recharts |
| Future iOS packaging | Capacitor + Xcode |

## 4. UX and navigation

### Visual direction
- Minimalist Light interface.
- White/light neutral surfaces, green/emerald as primary accent, soft category colors.
- Strong, modern typography with clear numeric hierarchy.
- Mobile-first cards, rounded surfaces, restrained shadows, accessible contrast.

### Entry flow
1. Welcome/onboarding screen with FinTrack branding, greeting/value proposition, feature highlights, and a **Get Started** CTA.
2. **Get Started** opens registration.
3. **I already have an account** opens login.
4. Successful authentication opens Dashboard.

### Primary navigation
- Home
- Activity
- Add (+)
- Accounts
- Insights

Budget, Debt, Investment, Categories, and Settings are accessible from secondary navigation or relevant dashboard links.

### Transaction entry UX
Use **Amount First**:
1. Enter amount.
2. Select transaction type.
3. Select category where relevant.
4. Select account/payment source.
5. Date defaults to today; note is optional.
6. Save.

Use a category grid, flat categories (no subcategory drill-down), and Smart Favorites (frequently used categories appear first).

## 5. Accounts and balances

V1 supports these account roles, which users can rename/manage as appropriate:
- Main Account
- Spending Account
- Transport Account
- Investment Account
- Cash Wallet

Accounts represent places where money/assets are held. A cash withdrawal is a transfer from a bank/account to Cash Wallet, not an expense. All cash withdrawals feed one Cash Wallet regardless of their source account.

**Balance rule:** account opening balance + the sum of its transaction ledger movements. Do not maintain an independently editable current-balance field as a second source of truth.

## 6. Transaction management

Four top-level transaction types:

| Type | Effect |
|---|---|
| Income | Increases the selected asset account and income reporting |
| Expense | Decreases the selected asset account, or increases a liability account when paid by credit/PayLater; counted as expense |
| Transfer | Moves value between accounts; not income/expense |
| Investment | Moves money between cash/bank and an investment account/holding; not consumption expense |

- Each transaction has amount, date, optional note, owner, and relevant category/account references.
- Expense category and payment source are separate concepts.
- Transfers between a user's own accounts do not affect income or expense totals.
- Cash withdrawal is recorded as Transfer.
- Credit-card/PayLater purchase is an Expense and increases the associated liability.
- Paying a credit card/PayLater balance reduces the cash account and liability; it is not a second expense.
- Transaction edits/deletes must update ledger effects atomically and retain referential integrity.

## 7. Cash management

Example: withdraw Rp300,000 to Cash Wallet. Record a transfer: source account -Rp300,000, Cash Wallet +Rp300,000. Later record fuel Rp100,000 and food Rp80,000 as separate expenses paid from Cash Wallet. Remaining cash is Rp120,000.

## 8. Budget management

Method: Zero-Based Budgeting with category envelopes.
- Set a budget allocation per category for each salary cycle.
- Weekly amounts are a guide/partition of the cycle's category allocation, not additional money and not separate transactions.
- Transactions are recorded once and affect the budget period containing their date.
- Unused weekly allowance rolls forward within the same category.
- Overspending creates a negative carry-forward against later weekly allowance.
- Weekly periods are calculated proportionally by calendar days so the sum of weekly allocations equals the category's full cycle allocation, including cycles that span partial weeks or five calendar weeks.
- Reallocation moves budget from one category to another; it does not change account balances, transactions, expenses, or total cycle budget. Save reallocation history.
- Reallocation is used when a destination category needs more allocation than it has available; do not add unnecessary complexity when it already has enough.
- A new salary cycle starts with fresh category allocations and resets weekly rollover.

### Automatic salary-based budget cycle
Salary is expected by the 25th. Calculate the cycle start automatically:
- If the 25th is Monday–Friday: use the 25th.
- If Saturday: use Friday the 24th.
- If Sunday: use Friday the 23rd.

The cycle ends the day before the next cycle start. Example: 25 Oct to 24 Nov; if the October 25th is a Sunday, the cycle starts 23 Oct and ends 22 Nov. Keep calendar-month reporting available separately from salary-cycle budgeting.

## 9. Debt management

Use integrated debt tracking.

Debt types:
- Credit Card
- PayLater
- Personal Loan
- Installment
- Personal Debt (friends/family)

Requirements:
- Create a debt record and associate it with a liability account.
- Credit-card/PayLater purchases create an expense and increase liability.
- Support manual opening debt balances for loans/personal debts.
- Track due date, outstanding balance, payment history, and monthly payments.
- Support partial and full payments.
- Principal repayment is not a second expense.
- V1 does not calculate interest, APR, or fees.

**Open business rule:** if a user pays more than the outstanding debt (e.g. Rp300,000 against Rp280,000), the UI must not silently overpay or create an unexplained negative liability. Until an explicit product rule is approved, prevent payment above outstanding balance or require the user to explicitly allocate the excess as a separate amount/transaction.

## 10. Investment tracking

V1:
- Create investment holdings/instruments.
- Record buy, sell, and redemption.
- Record date, amount, source/destination account, and optional note.
- Show total contributed/current tracked balance and transaction history based on recorded movements.
- Investment movements are not consumption expenses.

V2 (out of V1): units, unit price, average cost, market valuation, realized/unrealized gain/loss, dividends/returns, and performance chart.

## 11. Categories

- Flat categories; no nested category drill-down in V1.
- Default categories cannot be deleted but can be deactivated.
- Users can create and edit custom categories.
- A custom category with transaction history must be archived/deactivated rather than hard-deleted.
- Category type distinguishes expense, income, and investment use.

## 12. Dashboard and insights

Dashboard:
- Total asset balance (with liabilities shown separately or net worth clearly labeled).
- Income and expense for the current salary cycle.
- Account summary.
- Budget progress.
- Debt summary.
- Recent transactions.

Insights:
- Income vs Expense.
- Expense by category.
- Budget vs Actual.
- Transaction history and period summaries.
- Allow salary-cycle and calendar-month period views where appropriate.

## 13. Security and data integrity

- Supabase Auth for authentication.
- Every user-owned row includes `user_id` and is protected by Row Level Security (RLS).
- A user can only read/write their own data; default categories may be shared read-only.
- Validate transaction amounts and account ownership server-side.
- Multi-row transaction posting must be atomic (use a PostgreSQL function/RPC or equivalent transaction-safe server operation).
- Do not trust client-calculated balances.

## 14. V1 scope and exclusions

Included: authentication, welcome/login/register, accounts, income/expense/transfer/investment transaction entry, cash wallet, category management, salary-cycle budgets, weekly rollover/reallocation, debt tracking and payments, basic investment tracking, dashboard, insights.

Excluded from V1: offline-first sync, bank API integration, automatic bank statement import, OCR receipt scanning, interest/APR engine, advanced investment valuation, shared household budgets, multi-currency conversion, and native iOS app release.

## 15. Suggested delivery phases

1. Foundation: Next.js setup, Supabase Auth, profiles, RLS, design system, welcome/login/register.
2. Ledger core: accounts, categories, transactions, transaction entries, balance views.
3. Daily use: dashboard, activity, transaction entry, cash wallet.
4. Planning: salary cycle, category budgets, weekly calculations, reallocations.
5. Liabilities/assets: debt records and payments, investment tracking.
6. Insights, QA, security review, deployment.

## 16. Acceptance criteria (high level)

- A user cannot access another user's private financial data.
- A transfer changes two account balances but not income/expense totals.
- A cash withdrawal is a transfer; later cash purchases are expenses from Cash Wallet.
- An expense paid by a liability account increases debt and is counted once as expense.
- A debt payment reduces cash and debt without creating a second expense.
- Account balances are derived from opening balances and ledger entries.
- Budget reallocation changes category allocations only and is auditable.
- Weekly allocations sum exactly to the cycle's category allocation.
- The salary-cycle start follows the approved 25th/weekend rule.
