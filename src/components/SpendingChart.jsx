import { BarChart3 } from 'lucide-react'

function SpendingChart({ series, periodLabel, formatCurrency }) {
  const points = series?.points ?? []
  const maxVal = points.reduce(
    (max, item) => Math.max(max, item.income, item.expenses),
    0,
  )
  const hasActivity = maxVal > 0

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">
            {series?.granularity === 'week'
              ? 'Spending & Income Breakdown'
              : 'Monthly Income vs. Spending'}
          </h2>
          <p className="mt-0.5 text-xs text-muted">{periodLabel}</p>
        </div>

        <div className="flex items-center gap-4 text-xs font-medium text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-income" />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-expense" />
            Expenses
          </span>
        </div>
      </div>

      {!hasActivity ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-background/60 px-4 py-12 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl bg-surface text-muted shadow-xs">
            <BarChart3 size={20} />
          </div>
          <p className="mt-3 text-sm font-medium text-ink">No cashflow activity</p>
          <p className="mt-1 max-w-xs text-xs text-muted">
            No income or expense transactions were recorded for this period.
          </p>
        </div>
      ) : (
        <div className="mt-6">
          <div className="relative flex h-56 items-end gap-3 border-b border-line px-1 pt-6 sm:gap-5">
            <div className="pointer-events-none absolute inset-x-0 top-6 bottom-0 flex flex-col justify-between">
              <span className="border-t border-dashed border-line/80" />
              <span className="border-t border-dashed border-line/80" />
              <span className="border-t border-dashed border-line/80" />
            </div>

            {points.map((point) => {
              const incomeHeight =
                point.income > 0 ? Math.max((point.income / maxVal) * 100, 4) : 0
              const expenseHeight =
                point.expenses > 0 ? Math.max((point.expenses / maxVal) * 100, 4) : 0

              return (
                <div
                  key={point.key}
                  className="relative z-10 flex h-full flex-1 flex-col items-center justify-end"
                >
                  <div className="flex h-full w-full max-w-16 items-end justify-center gap-1.5 pb-1">
                    <div
                      title={`Income: ${formatCurrency(point.income)}`}
                      style={{ height: `${incomeHeight}%` }}
                      className="w-1/2 rounded-t-md bg-income/90 transition-all duration-300 hover:bg-income"
                    />
                    <div
                      title={`Expenses: ${formatCurrency(point.expenses)}`}
                      style={{ height: `${expenseHeight}%` }}
                      className="w-1/2 rounded-t-md bg-expense/90 transition-all duration-300 hover:bg-expense"
                    />
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-3 flex gap-3 px-1 sm:gap-5">
            {points.map((point) => (
              <div key={point.key} className="flex-1 text-center">
                <p className="text-xs font-medium text-ink">{point.label}</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  -{formatCurrency(point.expenses)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

export default SpendingChart
