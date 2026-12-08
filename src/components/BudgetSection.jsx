import { useState } from 'react'
import { AlertTriangle, CheckCircle2, Pencil, Plus, Target, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { calculateBudgetUtilization } from '../lib/finance'
import { deleteBudget, upsertBudget } from '../services/financeService'

function formatMonthLabel(monthKey) {
  if (!monthKey) return ''
  const date = new Date(`${monthKey}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return monthKey
  return date.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function getStatusMeta(status) {
  if (status === 'over-budget') {
    return {
      label: 'Over Budget',
      barClass: 'bg-expense',
      badgeClass: 'bg-red-50 text-expense border-red-200',
      icon: AlertTriangle,
    }
  }
  if (status === 'warning') {
    return {
      label: 'Near Limit',
      barClass: 'bg-warning',
      badgeClass: 'bg-amber-50 text-warning border-amber-200',
      icon: AlertTriangle,
    }
  }
  return {
    label: 'On Track',
    barClass: 'bg-primary',
    badgeClass: 'bg-emerald-50 text-primary border-emerald-200',
    icon: CheckCircle2,
  }
}

function BudgetSection({
  budgets,
  expenseCategories,
  monthTransactions,
  budgetMonth,
  formatCurrency,
  onBudgetsChanged,
}) {
  const [formOpen, setFormOpen] = useState(false)
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [limitInput, setLimitInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  const spentByCategory = new Map()
  for (const tx of monthTransactions) {
    if (tx.type !== 'expense') continue
    const prev = spentByCategory.get(tx.category_id) ?? 0
    spentByCategory.set(tx.category_id, prev + Number(tx.amount || 0))
  }

  const openCreateForm = () => {
    const budgetedIds = new Set(budgets.map((b) => b.category_id))
    const firstUnbudgeted = expenseCategories.find((c) => !budgetedIds.has(c.id))
    const fallback = expenseCategories[0]
    setSelectedCategoryId((firstUnbudgeted ?? fallback)?.id ?? '')
    setLimitInput('')
    setFormOpen(true)
  }

  const openEditForm = (budget) => {
    setSelectedCategoryId(budget.category_id)
    setLimitInput(String(budget.limit_amount))
    setFormOpen(true)
  }

  const handleSave = async (event) => {
    event.preventDefault()
    const amount = Number(limitInput)
    if (!selectedCategoryId) {
      toast.error('Select an expense category.')
      return
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a monthly budget limit greater than zero.')
      return
    }

    setSaving(true)
    try {
      await upsertBudget({
        categoryId: selectedCategoryId,
        month: budgetMonth,
        limitAmount: amount,
      })
      toast.success('Monthly budget saved.')
      setFormOpen(false)
      setLimitInput('')
      await onBudgetsChanged()
    } catch (error) {
      toast.error(error.message || 'Unable to save budget.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (budgetId) => {
    setDeletingId(budgetId)
    try {
      await deleteBudget(budgetId)
      toast.success('Budget removed.')
      await onBudgetsChanged()
    } catch (error) {
      toast.error(error.message || 'Unable to delete budget.')
    } finally {
      setDeletingId(null)
    }
  }

  const monthLabel = formatMonthLabel(budgetMonth)

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">Category Budgets</h2>
          <p className="mt-0.5 text-xs text-muted">
            Monthly spending limits for {monthLabel}
          </p>
        </div>

        <button
          type="button"
          disabled={expenseCategories.length === 0}
          onClick={() => (formOpen ? setFormOpen(false) : openCreateForm())}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
        >
          {formOpen ? <X size={14} /> : <Plus size={14} />}
          <span>{formOpen ? 'Close' : 'Set Budget'}</span>
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSave}
          className="mt-4 grid gap-3 rounded-xl border border-line bg-background p-4 sm:grid-cols-[1fr_160px_auto] sm:items-end"
        >
          <div>
            <label
              htmlFor="budgetCategory"
              className="mb-1 block text-xs font-medium text-ink"
            >
              Expense Category
            </label>
            <select
              id="budgetCategory"
              value={selectedCategoryId}
              onChange={(event) => setSelectedCategoryId(event.target.value)}
              disabled={saving}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-primary"
            >
              {expenseCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="budgetLimit"
              className="mb-1 block text-xs font-medium text-ink"
            >
              Monthly Limit
            </label>
            <input
              id="budgetLimit"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="500.00"
              value={limitInput}
              onChange={(event) => setLimitInput(event.target.value)}
              disabled={saving}
              className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Budget'}
          </button>
        </form>
      )}

      {budgets.length === 0 ? (
        <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-background/60 px-4 py-10 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl bg-surface text-muted shadow-xs">
            <Target size={20} />
          </div>
          <p className="mt-3 text-sm font-medium text-ink">No budgets set for {monthLabel}</p>
          <p className="mt-1 max-w-sm text-xs text-muted">
            Set monthly category limits to track spending thresholds and get early warnings.
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {budgets.map((budget) => {
            const spent = spentByCategory.get(budget.category_id) ?? 0
            const utilization = calculateBudgetUtilization(spent, budget.limit_amount)
            const statusMeta = getStatusMeta(utilization.status)
            const StatusIcon = statusMeta.icon
            const categoryName = budget.category?.name ?? 'Category'
            const categoryColor = budget.category?.color ?? '#15803d'

            return (
              <div
                key={budget.id}
                className="rounded-xl border border-line bg-background/40 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="size-3 rounded-full"
                      style={{ backgroundColor: categoryColor }}
                    />
                    <span className="text-sm font-semibold text-ink">{categoryName}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                    >
                      <StatusIcon size={12} />
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-ink">
                      {formatCurrency(utilization.spent)} / {formatCurrency(utilization.budget)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditForm(budget)}
                      aria-label={`Edit ${categoryName} budget`}
                      className="rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-primary"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === budget.id}
                      onClick={() => handleDelete(budget.id)}
                      aria-label={`Delete ${categoryName} budget`}
                      className="rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-expense disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-line">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${statusMeta.barClass}`}
                    style={{ width: `${utilization.cappedPercentage}%` }}
                  />
                </div>

                <div className="mt-2 flex items-center justify-between text-xs text-muted">
                  <span>{utilization.percentage.toFixed(1)}% used</span>
                  <span>
                    {utilization.remaining >= 0
                      ? `${formatCurrency(utilization.remaining)} remaining`
                      : `${formatCurrency(Math.abs(utilization.remaining))} over limit`}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default BudgetSection
