# FinTrack — Project Status

## 1. Completed Features

- **Authentication & Session Security (`/auth`)**:
  - Split-layout FinTrack sign-in and registration UI (`src/pages/AuthPage.jsx`) connected to Supabase Auth via `src/context/AuthContext.jsx`.
  - Email/password sign-in, account registration with email confirmation support, password reset emails, persistent sessions (`getSession` + `onAuthStateChange`), sign-out, and protected routing (`src/components/ProtectedRoute.jsx`) across `/dashboard` and `/transactions`.
  - Demo user sign-in experience (`Demo User 1` and `Demo User 2`) supporting optional server-side 1-click Edge Function login (`supabase/functions/demo-login/index.ts`) with email pre-fill fallback—never exposing passwords or service-role keys in frontend code.
- **Dashboard & Budget Management (`/dashboard`)**:
  - Personalized welcome header, manual refresh, and period selector (`This Month`, `Last Month`, `Custom Range`) in `src/pages/DashboardPage.jsx`.
  - Four KPI cards: **Total Income**, **Total Expenses**, **Net Balance**, and **Net Savings**.
  - Lightweight CSS-based Income vs. Spending chart (`src/components/SpendingChart.jsx`) and category expense breakdown.
  - Category budget management (`src/components/BudgetSection.jsx`) to create, edit, and delete monthly category budgets with `< 80%` (On Track), `80% to < 100%` (Near Limit), and `>= 100%` (Over Budget) indicators and zero-budget safety.
  - Recent transactions list and loading, error, and empty states.
- **Transactions, Recurring Scheduling & CSV Export (`/transactions`)**:
  - Full CRUD transaction table and responsive mobile cards (`src/pages/TransactionsPage.jsx` + `src/components/TransactionModal.jsx`).
  - Search by description, filter by type/category/date range, sort by date (newest/oldest), pagination (`10` per page), and inline category creation (`createCategory`).
  - Monthly recurring transaction toggle (`is_recurring` + `next_recurring_date` calculated via `getNextRecurringDate`) with recurring table badges and no automatic duplicate generation.
  - Downloadable RFC 4180 CSV export (`transactionsToCsv`) respecting active filters and date ranges while handling empty datasets safely.
- **Standalone Financial Logic & Automated Tests**:
  - `src/lib/finance.js` (`calculateTotals`, `calculateBudgetUtilization`, `validateTransaction`, `getNextRecurringDate`, `getPeriodDateRange`, `calculateExpenseBreakdown`, `calculateSpendingChartSeries`, `transactionsToCsv`).
  - Automated unit and service ownership tests in `tests/finance.test.js` and `tests/financeService.test.js` via `node --test`.
- **CI Workflow**:
  - `.github/workflows/ci.yml` runs `npm ci`, `npm test`, and `npm run build` on pushes and pull requests using GitHub Actions secrets.

## 2. Project Architecture

```text
hackathon-app/
├── .github/workflows/ci.yml           # GitHub Actions CI (install, test, build)
├── .env                               # Local Vite Supabase env vars (ignored by .gitignore)
├── .gitignore                         # Excludes .env, .env.*, node_modules, dist
├── index.html                         # Inter font & FinTrack entry HTML
├── package.json                       # Scripts: dev, build, test, lint, preview
├── vite.config.js                     # Vite + React + Tailwind CSS v4 plugin
├── PROJECT_STATUS.md                  # Final architecture, setup, and status reference
├── supabase/
│   ├── fix_database.sql               # Idempotent DB repair, backfill, grants, RLS & schema reload
│   ├── schema.sql                     # Initial tables, triggers, composite ownership FKs & RLS
│   ├── seed.sql                       # ~2 months of fictional data for demo1 & demo2
│   └── functions/demo-login/index.ts  # Optional passwordless server-side demo login
├── tests/
│   ├── finance.test.js                # Financial calculation, date, validation & CSV tests
│   └── financeService.test.js         # Service CRUD, ownership & auth guard tests (mocked)
└── src/
    ├── App.jsx                        # AuthProvider, Toaster, and 3 routes (/auth, /dashboard, /transactions)
    ├── index.css                      # Tailwind v4 @import and FinTrack @theme tokens
    ├── main.jsx
    ├── components/
    │   ├── AppHeader.jsx              # Shared authenticated navigation & sign-out bar
    │   ├── BudgetSection.jsx          # Monthly budget CRUD and utilization progress
    │   ├── PlaceholderShell.jsx       # Retained shared shell helper
    │   ├── ProtectedRoute.jsx         # ProtectedRoute & PublicOnlyRoute guards
    │   ├── SpendingChart.jsx          # Lightweight CSS-based income/expense chart
    │   └── TransactionModal.jsx       # Add/edit transaction modal + inline category form
    ├── context/
    │   └── AuthContext.jsx            # Supabase Auth session & demo login context
    ├── lib/
    │   ├── finance.js                 # Pure financial calculations, dates, validation & CSV
    │   └── supabase.js                # Validated Supabase browser client
    ├── pages/
    │   ├── AuthPage.jsx               # Sign-in / Sign-up / Forgot Password / Demo login UI
    │   ├── DashboardPage.jsx          # Financial overview dashboard
    │   └── TransactionsPage.jsx       # Transactions CRUD, filters, pagination & CSV export
    └── services/
        ├── financeServiceCore.js      # Testable RLS-aligned Supabase data access factory
        └── financeService.js          # Bound singleton exports using src/lib/supabase.js
```

## 3. Database Setup Instructions

Run the SQL scripts in order inside **Supabase Dashboard → SQL Editor**:
1. **`supabase/fix_database.sql`** (or `supabase/schema.sql` on a fresh database): Idempotently creates/repairs `profiles`, `categories`, `transactions`, and `budgets`, backfills `profiles` for existing `auth.users`, ensures `authenticated` schema grants and strict per-user RLS policies, and runs `NOTIFY pgrst, 'reload schema';`.
2. Create the two demo Auth users (see Section 5 below).
3. **`supabase/seed.sql`**: Populates categories, two months of monthly budgets, and ~2 months of transactions for `demo1@fintrack.app` and `demo2@fintrack.app`.

## 4. Environment Variable Requirements

Configure `.env` locally (never commit `.env` or secret keys):
- `VITE_SUPABASE_URL` — Your Supabase project URL (`https://<project-ref>.supabase.co`)
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Your Supabase client publishable/anon key

`src/lib/supabase.js` validates that both variables are present and that `VITE_SUPABASE_URL` is a valid `http://` or `https://` URL before creating the Supabase client.

## 5. Demo Account Setup

1. In **Supabase Dashboard → Authentication → Users → Add user** (enable **Auto Confirm User**), create:
   - `demo1@fintrack.app` (Alex Rivera)
   - `demo2@fintrack.app` (Jordan Chen)
2. Run `supabase/seed.sql` in the SQL Editor.
3. **Optional 1-click demo login**: Deploy `supabase/functions/demo-login` (`supabase functions deploy demo-login --no-verify-jwt`). Without deploying it, clicking **Demo User 1** or **Demo User 2** pre-fills the demo email so you can sign in with the password you configured in step 1.
4. In **Authentication → URL Configuration**, add your local/deployed URL (`http://localhost:5173/auth`) to **Redirect URLs**.

## 6. Test Commands

- Run automated unit & mocked service ownership tests:
  ```bash
  npm test
  ```
- Run production build:
  ```bash
  npm run build
  ```

## 7. GitHub Actions Setup

- Workflow file: `.github/workflows/ci.yml` (runs on `push` and `pull_request` for `main` / `master`).
- Add these repository secrets under **GitHub → Settings → Secrets and variables → Actions**:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`
- Never commit `.env` or `SUPABASE_SERVICE_ROLE_KEY`.

## 8. Known Limitations

- **Mocked Service Layer in Automated Tests**: `tests/financeService.test.js` verifies service-layer validation, CRUD behavior, and ownership checks against an in-memory mock Supabase client so CI and local runs never touch production data. Live PostgreSQL/RLS integration testing requires configuring a separate test Supabase project.
- **`.env` Tracked in Initial Commit**: `.gitignore` excludes `.env` and `.env.*`, though `.env` was committed in `4b09274`. Run `git rm --cached .env` if you want Git to stop tracking `.env` in future commits.
- **`npm run lint` Blocked in Local Windows Environment**: `oxlint`'s native `.node` binding is blocked by local Windows Application Control policy; CI runs `npm test` and `npm run build`.
- **Bundle Size Warning**: Vite reports `dist/assets/index-*.js` exceeds 500 kB after minification (non-blocking).
