import { useEffect, useState } from 'react'
import { Loader2, Plus, Repeat, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  formatIsoDate,
  getNextRecurringDate,
  validateTransaction,
} from '../lib/finance'
import { createCategory } from '../services/financeService'

const CATEGORY_COLORS = [
  '#15803d',
  '#16a34a',
  '#dc2626',
  '#ea580c',
  '#d97706',
  '#2563eb',
  '#0891b2',
  '#7c3aed',
]

function getTodayIso() {
  const now = new Date()
  return formatIsoDate({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  })
}

function TransactionModal({
  open,
  initialTransaction,
  categories,
  onClose,
  onSave,
  onCategoryCreated,
}) {
  const isEditing = Boolean(initialTransaction)

  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [transactionDate, setTransactionDate] = useState(getTodayIso)
  const [description, setDescription] = useState('')
  const [notes, setNotes] = useState('')
  const [isRecurring, setIsRecurring] = useState(false)
  const [nextRecurringDate, setNextRecurringDate] = useState('')
  const [saving, setSaving] = useState(false)

  // Inline category creation state
  const [creatingCategory, setCreatingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [newCategoryColor, setNewCategoryColor] = useState('#15803d')
  const [savingCategory, setSavingCategory] = useState(false)

  const availableCategories = categories.filter((c) => c.type === type)

  useEffect(() => {
    if (!open) return

    if (initialTransaction) {
      const initialType = initialTransaction.type || 'expense'
      setType(initialType)
      setAmount(String(initialTransaction.amount ?? ''))
      setCategoryId(initialTransaction.category_id ?? '')
      setTransactionDate(initialTransaction.transaction_date ?? getTodayIso())
      setDescription(initialTransaction.description ?? '')
      setNotes(initialTransaction.notes ?? '')
      setIsRecurring(Boolean(initialTransaction.is_recurring))
      setNextRecurringDate(initialTransaction.next_recurring_date ?? '')
    } else {
      const today = getTodayIso()
      const defaultExpenseCat = categories.find((c) => c.type === 'expense')
      setType('expense')
      setAmount('')
      setCategoryId(defaultExpenseCat?.id ?? '')
      setTransactionDate(today)
      setDescription('')
      setNotes('')
      setIsRecurring(false)
      setNextRecurringDate('')
    }

    setCreatingCategory(false)
    setNewCategoryName('')
    setNewCategoryColor('#15803d')
  }, [open, initialTransaction, categories])

  if (!open) return null

  const handleTypeChange = (nextType) => {
    setType(nextType)
    const matching = categories.filter((c) => c.type === nextType)
    if (!matching.some((c) => c.id === categoryId)) {
      setCategoryId(matching[0]?.id ?? '')
    }
    setNewCategoryColor(nextType === 'income' ? '#16a34a' : '#dc2626')
  }

  const handleDateChange = (nextDate) => {
    setTransactionDate(nextDate)
    if (isRecurring) {
      const suggested = getNextRecurringDate(nextDate)
      if (suggested) setNextRecurringDate(suggested)
    }
  }

  const handleRecurringToggle = (checked) => {
    setIsRecurring(checked)
    if (checked) {
      const suggested = getNextRecurringDate(transactionDate)
      setNextRecurringDate(suggested ?? '')
    } else {
      setNextRecurringDate('')
    }
  }

  const handleCreateInlineCategory = async () => {
    if (!newCategoryName.trim()) {
      toast.error('Enter a category name.')
      return
    }

    setSavingCategory(true)
    try {
      const created = await createCategory({
        name: newCategoryName,
        type,
        color: newCategoryColor,
      })
      toast.success(`Added "${created.name}" category.`)
      await onCategoryCreated(created)
      setCategoryId(created.id)
      setNewCategoryName('')
      setCreatingCategory(false)
    } catch (error) {
      toast.error(error.message || 'Unable to create category.')
    } finally {
      setSavingCategory(false)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    const payload = {
      type,
      categoryId,
      amount,
      description,
      notes,
      transactionDate,
      isRecurring,
      nextRecurringDate: isRecurring ? nextRecurringDate : null,
    }

    const validation = validateTransaction(payload)
    if (!validation.valid) {
      toast.error(validation.message || 'Check the transaction fields.')
      return
    }

    setSaving(true)
    try {
      await onSave(payload)
      onClose()
    } catch (error) {
      toast.error(error.message || 'Unable to save transaction.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-lg">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="tx-modal-title" className="text-lg font-semibold text-ink">
              {isEditing ? 'Edit Transaction' : 'Add Transaction'}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {isEditing
                ? 'Update the details for this transaction.'
                : 'Record an income or expense entry.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-muted transition hover:bg-background hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-background p-1">
            {[
              { value: 'expense', label: 'Expense' },
              { value: 'income', label: 'Income' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={saving}
                onClick={() => handleTypeChange(option.value)}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  type === option.value
                    ? option.value === 'income'
                      ? 'bg-income text-white'
                      : 'bg-expense text-white'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="txAmount" className="mb-1 block text-xs font-medium text-ink">
                Amount
              </label>
              <input
                id="txAmount"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                disabled={saving}
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-primary"
              />
            </div>

            <div>
              <label htmlFor="txDate" className="mb-1 block text-xs font-medium text-ink">
                Date
              </label>
              <input
                id="txDate"
                type="date"
                value={transactionDate}
                onChange={(event) => handleDateChange(event.target.value)}
                disabled={saving}
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="txCategory" className="text-xs font-medium text-ink">
                Category
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={() => setCreatingCategory((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-dark"
              >
                <Plus size={13} />
                {creatingCategory ? 'Cancel new category' : 'New category'}
              </button>
            </div>

            <select
              id="txCategory"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              disabled={saving || availableCategories.length === 0}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-primary"
            >
              {availableCategories.length === 0 ? (
                <option value="">No {type} categories available</option>
              ) : (
                availableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))
              )}
            </select>

            {creatingCategory && (
              <div className="mt-2.5 space-y-2.5 rounded-xl border border-line bg-background p-3">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    placeholder={`New ${type} category name`}
                    value={newCategoryName}
                    onChange={(event) => setNewCategoryName(event.target.value)}
                    disabled={savingCategory}
                    className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-sm text-ink outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    disabled={savingCategory}
                    onClick={handleCreateInlineCategory}
                    className="rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
                  >
                    {savingCategory ? 'Adding...' : 'Add'}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-muted">Color:</span>
                  {CATEGORY_COLORS.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => setNewCategoryColor(swatch)}
                      aria-label={`Select color ${swatch}`}
                      style={{ backgroundColor: swatch }}
                      className={`size-5 rounded-full transition ${
                        newCategoryColor === swatch
                          ? 'ring-2 ring-ink ring-offset-2'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="txDescription" className="mb-1 block text-xs font-medium text-ink">
              Description
            </label>
            <input
              id="txDescription"
              type="text"
              maxLength={200}
              placeholder="e.g. Trader Joe's groceries"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={saving}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-primary"
            />
          </div>

          <div>
            <label htmlFor="txNotes" className="mb-1 block text-xs font-medium text-ink">
              Notes (optional)
            </label>
            <input
              id="txNotes"
              type="text"
              placeholder="Optional memo"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              disabled={saving}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-primary"
            />
          </div>

          <div className="rounded-xl border border-line bg-background/60 p-3.5">
            <label className="flex items-center justify-between gap-3 text-sm font-medium text-ink">
              <span className="inline-flex items-center gap-2">
                <Repeat size={15} className="text-primary" />
                Recurring monthly transaction
              </span>
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(event) => handleRecurringToggle(event.target.checked)}
                disabled={saving}
                className="size-4 accent-primary"
              />
            </label>

            {isRecurring && (
              <div className="mt-3">
                <label
                  htmlFor="txNextRecurring"
                  className="mb-1 block text-xs font-medium text-muted"
                >
                  Next recurring date
                </label>
                <input
                  id="txNextRecurring"
                  type="date"
                  value={nextRecurringDate}
                  onChange={(event) => setNextRecurringDate(event.target.value)}
                  disabled={saving}
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-primary"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-background disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
            >
              {saving && <Loader2 size={15} className="animate-spin" />}
              <span>
                {saving
                  ? 'Saving...'
                  : isEditing
                    ? 'Save Changes'
                    : 'Add Transaction'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default TransactionModal
