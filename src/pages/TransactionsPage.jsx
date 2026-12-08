import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpDown,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import AppHeader from '../components/AppHeader'
import TransactionModal from '../components/TransactionModal'
import { calculateTotals, formatIsoDate, transactionsToCsv } from '../lib/finance'
import {
  createTransaction,
  deleteTransaction,
  ensureStarterCategories,
  fetchProfile,
  fetchTransactions,
  updateTransaction,
} from '../services/financeService'

const PAGE_SIZE = 10

function createCurrencyFormatter(currency = 'USD') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function TransactionsPage() {
  const [profile, setProfile] = useState(null)
  const [categories, setCategories] = useState([])
  const [transactions, setTransactions] = useState([])

  // Filters & sorting
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [sortOrder, setSortOrder] = useState('desc')
  const [page, setPage] = useState(1)

  // UI state
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingTx, setEditingTx] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const invalidDateRange = Boolean(startDate && endDate && startDate > endDate)

  const loadData = useCallback(async () => {
    if (invalidDateRange) {
      setError('Start date must be on or before end date.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const [profileData, categoryData, txData] = await Promise.all([
        fetchProfile(),
        ensureStarterCategories(),
        fetchTransactions({
          search,
          type: typeFilter || undefined,
          categoryId: categoryFilter || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          sortOrder,
        }),
      ])

      setProfile(profileData)
      setCategories(categoryData)
      setTransactions(txData)
    } catch (err) {
      setError(err.message || 'Unable to load transactions.')
    } finally {
      setLoading(false)
    }
  }, [invalidDateRange, search, typeFilter, categoryFilter, startDate, endDate, sortOrder])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    setPage(1)
  }, [search, typeFilter, categoryFilter, startDate, endDate, sortOrder])

  const currencyFormatter = useMemo(
    () => createCurrencyFormatter(profile?.currency || 'USD'),
    [profile?.currency],
  )
  const formatCurrency = useCallback(
    (value) => currencyFormatter.format(Number(value || 0)),
    [currencyFormatter],
  )

  const filterCategories = useMemo(() => {
    if (!typeFilter) return categories
    return categories.filter((c) => c.type === typeFilter)
  }, [categories, typeFilter])

  const totals = useMemo(() => calculateTotals(transactions), [transactions])

  const totalPages = Math.max(1, Math.ceil(transactions.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedTransactions = useMemo(() => {
    const startIdx = (safePage - 1) * PAGE_SIZE
    return transactions.slice(startIdx, startIdx + PAGE_SIZE)
  }, [transactions, safePage])

  const hasActiveFilters = Boolean(
    search.trim() || typeFilter || categoryFilter || startDate || endDate,
  )

  const handleResetFilters = () => {
    setSearch('')
    setTypeFilter('')
    setCategoryFilter('')
    setStartDate('')
    setEndDate('')
  }

  const handleTypeFilterChange = (nextType) => {
    setTypeFilter(nextType)
    if (nextType && categoryFilter) {
      const selected = categories.find((c) => c.id === categoryFilter)
      if (selected && selected.type !== nextType) {
        setCategoryFilter('')
      }
    }
  }

  const handleSaveTransaction = async (payload) => {
    if (editingTx) {
      await updateTransaction(editingTx.id, payload)
      toast.success('Transaction updated.')
    } else {
      await createTransaction(payload)
      toast.success('Transaction added.')
    }
    await loadData()
  }

  const handleCategoryCreated = async (created) => {
    setCategories((prev) =>
      [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
    )
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteTransaction(deleteTarget.id)
      toast.success('Transaction deleted.')
      setDeleteTarget(null)
      await loadData()
    } catch (err) {
      toast.error(err.message || 'Unable to delete transaction.')
    } finally {
      setDeleting(false)
    }
  }

  const handleExportCsv = () => {
    if (transactions.length === 0) {
      toast.info('No transactions to export for the current filters.')
      return
    }

    const csv = transactionsToCsv(transactions)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const now = new Date()
    const today = formatIsoDate({
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    })

    const link = document.createElement('a')
    link.href = url
    link.download = `fintrack-transactions-${today}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)

    toast.success(`Exported ${transactions.length} transaction(s) to CSV.`)
  }

  return (
    <div className="min-h-screen bg-background">
      <AppHeader activePath="/transactions" />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Transactions
            </h1>
            <p className="mt-1 text-sm text-muted">
              {transactions.length} matching{' '}
              {transactions.length === 1 ? 'entry' : 'entries'} • Income{' '}
              <span className="font-semibold text-income">
                {formatCurrency(totals.totalIncome)}
              </span>{' '}
              • Expenses{' '}
              <span className="font-semibold text-expense">
                {formatCurrency(totals.totalExpenses)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={loading || transactions.length === 0}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink shadow-xs transition hover:border-primary hover:text-primary disabled:opacity-50"
            >
              <Download size={16} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingTx(null)
                setModalOpen(true)
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-primary-dark"
            >
              <Plus size={16} />
              <span>Add Transaction</span>
            </button>
          </div>
        </div>

        <section className="rounded-2xl border border-line bg-surface p-4 shadow-sm">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search
                size={16}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
              />
              <input
                type="text"
                aria-label="Search by description"
                placeholder="Search description..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-full rounded-xl border border-line bg-background py-2 pr-3 pl-9 text-sm text-ink outline-none focus:border-primary"
              />
            </div>

            <select
              aria-label="Filter by type"
              value={typeFilter}
              onChange={(event) => handleTypeFilterChange(event.target.value)}
              className="rounded-xl border border-line bg-background px-3 py-2 text-sm text-ink outline-none focus:border-primary"
            >
              <option value="">All types</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="rounded-xl border border-line bg-background px-3 py-2 text-sm text-ink outline-none focus:border-primary"
            >
              <option value="">All categories</option>
              {filterCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <input
              type="date"
              aria-label="Filter start date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              className="rounded-xl border border-line bg-background px-3 py-2 text-sm text-ink outline-none focus:border-primary"
            />

            <input
              type="date"
              aria-label="Filter end date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              className="rounded-xl border border-line bg-background px-3 py-2 text-sm text-ink outline-none focus:border-primary"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-background px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-primary hover:text-primary"
            >
              <ArrowUpDown size={14} />
              <span>
                Date: {sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}
              </span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:text-primary-dark"
              >
                <RotateCcw size={13} />
                <span>Reset filters</span>
              </button>
            )}
          </div>
        </section>

        {error && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-expense">
            <div className="flex items-center gap-2.5">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-expense shadow-xs transition hover:bg-red-100"
            >
              Try again
            </button>
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          {loading ? (
            <div className="space-y-3 p-6">
              {[0, 1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="h-14 animate-pulse rounded-xl bg-background"
                />
              ))}
            </div>
          ) : transactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-background text-muted">
                <Receipt size={22} />
              </div>
              <h2 className="mt-4 text-base font-semibold text-ink">
                {hasActiveFilters
                  ? 'No transactions match your filters'
                  : 'No transactions yet'}
              </h2>
              <p className="mt-1 max-w-sm text-sm text-muted">
                {hasActiveFilters
                  ? 'Try adjusting your search query, type, category, or date range.'
                  : 'Add your first income or expense transaction to start tracking your finances.'}
              </p>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:border-primary hover:text-primary"
                >
                  Clear filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setEditingTx(null)
                    setModalOpen(true)
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-dark"
                >
                  <Plus size={15} />
                  <span>Add Transaction</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-background/70 text-xs font-semibold tracking-wide text-muted uppercase">
                      <th className="px-5 py-3.5">Date</th>
                      <th className="px-5 py-3.5">Description</th>
                      <th className="px-5 py-3.5">Category</th>
                      <th className="px-5 py-3.5">Type</th>
                      <th className="px-5 py-3.5 text-right">Amount</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {paginatedTransactions.map((tx) => {
                      const isIncome = tx.type === 'income'
                      return (
                        <tr key={tx.id} className="transition hover:bg-background/40">
                          <td className="px-5 py-4 whitespace-nowrap text-muted">
                            {tx.transaction_date}
                          </td>
                          <td className="px-5 py-4">
                            <p className="font-medium text-ink">{tx.description}</p>
                            {tx.notes && (
                              <p className="mt-0.5 text-xs text-muted">{tx.notes}</p>
                            )}
                            {tx.is_recurring && (
                              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-primary">
                                <Repeat size={11} />
                                Recurring • Next {tx.next_recurring_date}
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-2 text-ink">
                              <span
                                className="size-2.5 rounded-full"
                                style={{
                                  backgroundColor: tx.category?.color ?? '#64748b',
                                }}
                              />
                              {tx.category?.name ?? 'Uncategorized'}
                            </span>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                isIncome
                                  ? 'bg-emerald-50 text-income'
                                  : 'bg-red-50 text-expense'
                              }`}
                            >
                              {isIncome ? (
                                <ArrowDownLeft size={12} />
                              ) : (
                                <ArrowUpRight size={12} />
                              )}
                              {isIncome ? 'Income' : 'Expense'}
                            </span>
                          </td>
                          <td
                            className={`px-5 py-4 text-right font-semibold whitespace-nowrap ${
                              isIncome ? 'text-income' : 'text-expense'
                            }`}
                          >
                            {isIncome ? '+' : '-'}
                            {formatCurrency(tx.amount)}
                          </td>
                          <td className="px-5 py-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Edit ${tx.description}`}
                                onClick={() => {
                                  setEditingTx(tx)
                                  setModalOpen(true)
                                }}
                                className="rounded-lg p-1.5 text-muted transition hover:bg-background hover:text-primary"
                              >
                                <Pencil size={15} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${tx.description}`}
                                onClick={() => setDeleteTarget(tx)}
                                className="rounded-lg p-1.5 text-muted transition hover:bg-background hover:text-expense"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list */}
              <ul className="divide-y divide-line md:hidden">
                {paginatedTransactions.map((tx) => {
                  const isIncome = tx.type === 'income'
                  return (
                    <li key={tx.id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">
                            {tx.description}
                          </p>
                          <p className="mt-0.5 text-xs text-muted">
                            {tx.category?.name ?? 'Uncategorized'} • {tx.transaction_date}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-sm font-semibold ${
                            isIncome ? 'text-income' : 'text-expense'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {formatCurrency(tx.amount)}
                        </span>
                      </div>

                      {tx.is_recurring && (
                        <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-primary">
                          <Repeat size={11} />
                          Recurring • Next {tx.next_recurring_date}
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTx(tx)
                            setModalOpen(true)
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-ink"
                        >
                          <Pencil size={13} />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(tx)}
                          className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs font-medium text-expense"
                        >
                          <Trash2 size={13} />
                          Delete
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5 text-xs text-muted">
                  <span>
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safePage * PAGE_SIZE, transactions.length)} of{' '}
                    {transactions.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 font-medium text-ink transition hover:border-primary disabled:opacity-40"
                    >
                      <ChevronLeft size={14} />
                      Prev
                    </button>
                    <span className="font-medium text-ink">
                      Page {safePage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 font-medium text-ink transition hover:border-primary disabled:opacity-40"
                    >
                      Next
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <TransactionModal
        open={modalOpen}
        initialTransaction={editingTx}
        categories={categories}
        onClose={() => {
          setModalOpen(false)
          setEditingTx(null)
        }}
        onSave={handleSaveTransaction}
        onCategoryCreated={handleCategoryCreated}
      />

      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-lg">
            <h2 id="delete-modal-title" className="text-lg font-semibold text-ink">
              Delete transaction?
            </h2>
            <p className="mt-2 text-sm text-muted">
              This will permanently remove{' '}
              <span className="font-medium text-ink">{deleteTarget.description}</span>{' '}
              ({formatCurrency(deleteTarget.amount)}).
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-line px-4 py-2 text-sm font-semibold text-ink transition hover:bg-background disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-xl bg-expense px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TransactionsPage
