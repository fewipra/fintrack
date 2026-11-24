# Supabase and onboarding verification — 9 November 2026

## Automated checks

- npm test: 13 passing checks. Runs the actual SQL migration in PGlite with
  simulated Auth users/sessions and authenticated roles.
- Covers one-time bootstrap, persisted onboarding, calendar/payday calculations,
  posting signs, investment types, debt schedules, overpayment rollback,
  transaction edit/delete, category archive/restore, account deletion rules,
  ownership/RLS, and a controlled session age beyond 30 days.
- A lost-response test commits the write, simulates a disconnected response,
  retries through the repository, and verifies no duplicate header/ledger effects.
- npm run lint: passed. npm run build: passed, including TypeScript and all routes.

## Live Supabase checks

The user applied the migration to the new Free project. Public Auth settings
confirmed email/password enabled and email confirmation disabled for local tests.
Three synthetic QA Auth users were created; no existing user account was changed.
Their test workspaces remain separate from a real user's workspace.

Verified against the live project:

- Registration/login, one-time zero template creation and independent workspaces.
- Income, expense, asset transfer, investment buy/sell/redemption, debt creation
  and payment; account balances equal opening balances plus signed entries.
- Repeated request UUID returns one posting; overpayment fails without a partial
  mutation. Edit/delete replaces/removes the full ledger effect.
- Category archive/restore and rejection of cross-user reads, foreign mutations,
  and direct ledger writes through the public API.
- Incorrect current password was initially accepted by the project's default
  Auth configuration. After the user enabled Require current password when
  updating, incorrect current passwords were rejected, correct changes succeeded,
  and the new password authenticated successfully.

## Browser checks

- Three carousel pages, Next/Back, page indicators, keyboard arrows, register/login
  links and responsive artwork. Mobile touch swipe is implemented; actual touch
  gestures on a physical device were not exercised in this run.
- Completed all four wizard steps. Edited account opening balance and category
  name/mapping; refresh resumed the saved step with five accounts, without reseeding.
- Carousel and wizard account/category layouts checked at 320, 360, 390, 414,
  768 and 1280 px: no page-level horizontal overflow observed.
- Account editor checked at 320×480 and 844×390; form scrolls and Save/Cancel remain
  within the viewport when an input is focused. A physical iOS keyboard was not tested.
- Cookies restored login on refresh. Logout cleared the local workspace and a
  subsequent protected URL redirected to Login.
- Logged into the same account on localhost and the laptop's LAN IP. Saved account,
  category and transaction values loaded consistently; LAN HTTP posting succeeded.
- Expense category mapping populated Spending Account. Manual override posted
  against Main Account. Nominal input displayed dotted thousands.
- Saved expense and income persisted across refresh; Remaining matched income
  minus spending. Profile changes persisted after reload.
- Debt overpayment displayed a server error while retaining the entered amount.
  Valid payment showed source balance Rp6.7M → Rp5.7M and debt Rp3M → Rp2M,
  with the next payment moving from February 28 to March 31.
- New LAN browser session had no captured console warnings/errors in its tested flow.

Screenshots were saved under /tmp/fintrack-onboarding-j0dmyi, including welcome
mobile/desktop, wizard mobile/desktop, LAN Dashboard, and payment receipt.

## Boundaries

The 30-day deadline was tested with controlled database session times, not by
waiting 30 real days on hosted Auth. Browser reload and host-to-host login were
tested; restarting the physical browser and real iPhone Safari remain device checks.
Live SMTP confirmation/email-change delivery was not tested because this project
intentionally disables signup confirmation and has no production SMTP setup.
No offline sync is provided. Network-loss retry semantics were tested at the
repository/PostgreSQL boundary rather than by disabling the computer's Wi-Fi.
