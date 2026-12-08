import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  PieChart,
  PiggyBank,
  Receipt,
  RefreshCw,
  Repeat,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import AppHeader from '../components/AppHeader'
import BudgetSection from '../components/BudgetSection'
import SpendingChart from '../components/SpendingChart'
import { useAuth } from '../context/AuthContext'
import {
  calculateExpenseBreakdown,
  calculateSpendingChartSeries,
  calculateTotals,
  formatIsoDate,
  getPeriodDateRange,
} from '../lib/finance'
import {
  ensureStarterCategories,
  fetchBudgets,
  fetchProfile,
  fetchTransactions,
} from '../services/financeService'

function createCurrencyFormatter(currency = 'USD') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function getDefaultCustomDates() {
  const now = new Date()
  const start = formatIsoDate({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: 1,
  })
  const end = formatIsoDate({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  })
  return { start, end }
}

function DashboardPage() {
  const { user } = useAuth()
  const defaults = useMemo(() => getDefaultCustomDates(), [])

  const [period, setPeriod] = useState('this-month')
  const [customStart, setCustomStart] = useState(defaults.start)
  const [customEnd, setCustomEnd] = useState(defaults.end)

  const [profile, setProfile] = useState(null)
  const [categories, setCategories] = useState([])
  const [transactions, setTransactions] = useState([])
  const [monthTransactions, setMonthTransactions] = useState([])
  const [budgets, setBudgets] = useState([])

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)

  const invalidCustomRange =
    period === 'custom' && (!customStart || !customEnd || customStart > customEnd)

  const periodRange = useMemo(
    () => getPeriodDateRange(period, customStart, customEnd),
    [period, customStart, customEnd],
  )

  const loadDashboardData = useCallback(
    async ({ silent = false } = {}) => {
      if (invalidCustomRange) {
        setError('Custom start date must be on or before the end date.')
        setLoading(false)
        return
      }

      if (silent) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)

      try {
        const budgetMonthParts = periodRange.budgetMonth.split('-')
        const budgetYear = Number(budgetMonthParts[0])
        const budgetMonthNum = Number(budgetMonthParts[1])
        const budgetLastDay = new Date(
          Date.UTC(budgetYear, budgetMonthNum, 0),
        ).getUTCDate()
        const budgetMonthEnd = formatIsoDate({
          year: budgetYear,
          month: budgetMonthNum,
          day: budgetLastDay,
        })

        const needsSeparateBudgetTx =
          periodRange.startDate !== periodRange.budgetMonth ||
          periodRange.endDate !== budgetMonthEnd

        const [profileData, categoryData, txData, budgetData, budgetTxData] =
          await Promise.all([
            fetchProfile(),
            ensureStarterCategories(),
            fetchTransactions({
              startDate: periodRange.startDate,
              endDate: periodRange.endDate,
            }),
            fetchBudgets({ month: periodRange.budgetMonth }),
            needsSeparateBudgetTx
              ? fetchTransactions({
                  startDate: periodRange.budgetMonth,
                  endDate: budgetMonthEnd,
                })
              : Promise.resolve(null),
          ])

        setProfile(profileData)
        setCategories(categoryData)
        setTransactions(txData)
        setBudgets(budgetData)
        setMonthTransactions(budgetTxData ?? txData)
      } catch (err) {
        setError(err.message || 'Unable to load dashboard data.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [invalidCustomRange, periodRange],
  )

  useEffect(() => {
    loadDashboardData()
  }, [loadDashboardData])

  const currencyFormatter = useMemo(
    () => createCurrencyFormatter(profile?.currency || 'USD'),
    [profile?.currency],
  )
  const formatCurrency = useCallback(
    (value) => currencyFormatter.format(Number(value || 0)),
    [currencyFormatter],
  )

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'there'

  const totals = useMemo(() => calculateTotals(transactions), [transactions])
  const expenseBreakdown = useMemo(
    () => calculateExpenseBreakdown(transactions),
    [transactions],
  )
  const chartSeries = useMemo(
    () =>
      calculateSpendingChartSeries(
        transactions,
        periodRange.startDate,
        periodRange.endDate,
      ),
    [transactions, periodRange.startDate, periodRange.endDate],
  )
  const expenseCategories = useMemo(
    () => categories.filter((category) => category.type === 'expense'),
    [categories],
  )
  const recentTransactions = useMemo(() => transactions.slice(0, 6), [transactions])

  const savingsRate =
    totals.totalIncome > 0
      ? Math.round((totals.netSavings / totals.totalIncome) * 1000) / 10
      : 0

  const kpiCards = [
    {
      label: 'Total Income',
      value: formatCurrency(totals.totalIncome),
      hint: `${transactions.filter((t) => t.type === 'income').length} income entries`,
      icon: TrendingUp,
      accentClass: 'bg-emerald-50 text-income',
      valueClass: 'text-income',
    },
    {
      label: 'Total Expenses',
      value: formatCurrency(totals.totalExpenses),
      hint: `${transactions.filter((t) => t.type === 'expense').length} expense entries`,
      icon: TrendingDown,
      accentClass: 'bg-red-50 text-expense',
      valueClass: 'text-expense',
    },
    {
      label: 'Net Balance',
      value: formatCurrency(totals.netBalance),
      hint: totals.netBalance >= 0 ? 'Positive cashflow' : 'Spending exceeds income',
      icon: Scale,
      accentClass: 'bg-slate-100 text-ink',
      valueClass: totals.netBalance >= 0 ? 'text-ink' : 'text-expense',
    },
    {
      label: 'Net Savings',
      value: formatCurrency(totals.netSavings),
      hint:
        totals.totalIncome > 0
          ? `${savingsRate}% of income saved`
          : 'No income recorded in period',
      icon: PiggyBank,
      accentClass: 'bg-emerald-50 text-primary',
      valueClass: totals.netSavings >= 0 ? 'text-primary' : 'text-expense',
    },
  ]

  return (
    <div className="min-h-screen bg-background">
      <AppHeader activePath="/dashboard" />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Welcome back, {displayName}
            </h1>
            <p className="mt-1 text-sm text-muted">
              Financial overview for <span className="font-medium text-ink">{periodRange.label}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Period filter"
              className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-xs"
            >
              {[
                { key: 'this-month', label: 'This Month' },
                { key: 'last-month', label: 'Last Month' },
                { key: 'custom', label: 'Custom Range' },
              ].map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => setPeriod(option.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    period === option.key
                      ? 'bg-primary text-white'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={refreshing || loading}
              onClick={() => loadDashboardData({ silent: true })}
              aria-label="Refresh dashboard data"
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink shadow-xs transition hover:border-primary hover:text-primary disabled:opacity-60 sm:text-sm"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-end gap-4 rounded-2xl border border-line bg-surface p-4 shadow-xs">
            <div className="flex items-center gap-2 text-sm font-medium text-ink">
              <Calendar size={16} className="text-primary" />
              <span>Custom Range</span>
            </div>
            <div>
              <label htmlFor="customStart" className="mb-1 block text-xs font-medium text-muted">
                Start date
              </label>
              <input
                id="customStart"
                type="date"
                value={customStart}
                onChange={(event) => setCustomStart(event.target.value)}
                className="rounded-xl border border-line bg-background px-3 py-1.5 text-sm text-ink outline-none focus:border-primary"
              />
            </div>
            <div>
              <label htmlFor="customEnd" className="mb-1 block text-xs font-medium text-muted">
                End date
              </label>
              <input
                id="customEnd"
                type="date"
                value={customEnd}
                onChange={(event) => setCustomEnd(event.target.value)}
                className="rounded-xl border border-line bg-background px-3 py-1.5 text-sm text-ink outline-none focus:border-primary"
              />
            </div>
          </div>
        )}

        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-expense">
            <div className="flex items-center gap-2.5">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => loadDashboardData()}
              className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-expense shadow-xs transition hover:bg-red-100"
            >
              Try again
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="h-32 animate-pulse rounded-2xl border border-line bg-surface p-5"
                />
              ))}
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="h-72 animate-pulse rounded-2xl border border-line bg-surface lg:col-span-2" />
              <div className="h-72 animate-pulse rounded-2xl border border-line bg-surface" />
            </div>
          </div>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {kpiCards.map((card) => {
                const Icon = card.icon
                return (
                  <article
                    key={card.label}
                    className="rounded-2xl border border-line bg-surface p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-muted">{card.label}</p>
                      <div
                        className={`flex size-9 items-center justify-center rounded-xl ${card.accentClass}`}
                      >
                        <Icon size={18} />
                      </div>
                    </div>
                    <p className={`mt-3 text-2xl font-semibold tracking-tight ${card.valueClass}`}>
                      {card.value}
                    </p>
                    <p className="mt-1 text-xs text-muted">{card.hint}</p>
                  </article>
                )
              })}
            </section>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <SpendingChart
                  series={chartSeries}
                  periodLabel={periodRange.label}
                  formatCurrency={formatCurrency}
                />
              </div>

              <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
                <h2 className="text-base font-semibold text-ink">Expense Breakdown</h2>
                <p className="mt-0.5 text-xs text-muted">Spending by category</p>

                {expenseBreakdown.length === 0 ? (
                  <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-background/60 px-4 py-12 text-center">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-surface text-muted shadow-xs">
                      <PieChart size={20} />
                    </div>
                    <p className="mt-3 text-sm font-medium text-ink">No expenses yet</p>
                    <p className="mt-1 text-xs text-muted">
                      Category totals will appear once expenses exist in this period.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-5 space-y-4">
                    {expenseBreakdown.map((item) => (
                      <li key={item.categoryId}>
                        <div className="flex items-center justify-between gap-2 text-sm">
                          <span className="flex items-center gap-2 font-medium text-ink">
                            <span
                              className="size-2.5 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            {item.name}
                          </span>
                          <span className="font-semibold text-ink">
                            {formatCurrency(item.amount)}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(item.percentage, 100)}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                          <span className="w-11 text-right text-xs text-muted">
                            {item.percentage.toFixed(1)}%
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <BudgetSection
                budgets={budgets}
                expenseCategories={expenseCategories}
                monthTransactions={monthTransactions}
                budgetMonth={periodRange.budgetMonth}
                formatCurrency={formatCurrency}
                onBudgetsChanged={() => loadDashboardData({ silent: true })}
              />

              <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-ink">Recent Transactions</h2>
                    <p className="mt-0.5 text-xs text-muted">
                      Latest entries in {periodRange.label}
                    </p>
                  </div>
                  <Link
                    to="/transactions"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark"
                  >
                    <span>View all</span>
                    <ArrowRight size={14} />
                  </Link>
                </div>

                {recentTransactions.length === 0 ? (
                  <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-background/60 px-4 py-10 text-center">
                    <div className="flex size-10 items-center justify-center rounded-xl bg-surface text-muted shadow-xs">
                      <Receipt size={20} />
                    </div>
                    <p className="mt-3 text-sm font-medium text-ink">
                      No transactions in this period
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-muted">
                      Try switching to another date range or record new transactions on the Transactions page.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-5 divide-y divide-line">
                    {recentTransactions.map((tx) => {
                      const isIncome = tx.type === 'income'
                      return (
                        <li
                          key={tx.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
                                isIncome
                                  ? 'bg-emerald-50 text-income'
                                  : 'bg-red-50 text-expense'
                              }`}
                            >
                              {isIncome ? (
                                <ArrowDownLeft size={16} />
                              ) : (
                                <ArrowUpRight size={16} />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-ink">
                                {tx.description}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                                <span>{tx.category?.name ?? 'Uncategorized'}</span>
                                <span>•</span>
                                <span>{tx.transaction_date}</span>
                                {tx.is_recurring && (
                                  <span className="inline-flex items-center gap-1 text-primary">
                                    <Repeat size={11} />
                                    Recurring
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 text-sm font-semibold ${
                              isIncome ? 'text-income' : 'text-expense'
                            }`}
                          >
                            {isIncome ? '+' : '-'}
                            {formatCurrency(tx.amount)}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

export default DashboardPage
