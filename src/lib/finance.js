/**
 * Standalone financial calculation, date, and validation helpers.
 * Kept independent from UI components for predictable unit testing.
 */

function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function parseIsoDateParts(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return {
      year: value.getFullYear(),
      month: value.getMonth() + 1,
      day: value.getDate(),
    }
  }

  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const probe = new Date(Date.UTC(year, month - 1, day))

  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    return null
  }

  return { year, month, day }
}

export function formatIsoDate({ year, month, day }) {
  const yyyy = String(year).padStart(4, '0')
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/**
 * Calculate total income, total expenses, net balance, and net savings
 * for a list of transactions.
 */
export function calculateTotals(transactions) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return {
      totalIncome: 0,
      totalExpenses: 0,
      netBalance: 0,
      netSavings: 0,
    }
  }

  let rawIncome = 0
  let rawExpenses = 0

  for (const tx of transactions) {
    if (!tx || typeof tx !== 'object') continue
    const amount = Number(tx.amount)
    if (!Number.isFinite(amount) || amount <= 0) continue

    if (tx.type === 'income') {
      rawIncome += amount
    } else if (tx.type === 'expense') {
      rawExpenses += amount
    }
  }

  const totalIncome = roundCurrency(rawIncome)
  const totalExpenses = roundCurrency(rawExpenses)
  const netBalance = roundCurrency(totalIncome - totalExpenses)
  const netSavings = roundCurrency(totalIncome - totalExpenses)

  return {
    totalIncome,
    totalExpenses,
    netBalance,
    netSavings,
  }
}

/**
 * Calculate budget utilization percentage, remaining balance, and status.
 * Safely handles zero or invalid budget values without division errors.
 */
export function calculateBudgetUtilization(spent, budget) {
  const safeSpent = Number.isFinite(Number(spent)) ? Math.max(0, roundCurrency(Number(spent))) : 0
  const safeBudget = Number.isFinite(Number(budget)) ? Math.max(0, roundCurrency(Number(budget))) : 0

  if (safeBudget <= 0) {
    return {
      spent: safeSpent,
      budget: 0,
      percentage: 0,
      cappedPercentage: 0,
      remaining: 0,
      status: 'normal',
    }
  }

  const percentage = Math.round((safeSpent / safeBudget) * 1000) / 10
  const cappedPercentage = Math.min(Math.max(percentage, 0), 100)
  const remaining = roundCurrency(safeBudget - safeSpent)

  let status = 'normal'
  if (percentage >= 100) {
    status = 'over-budget'
  } else if (percentage >= 80) {
    status = 'warning'
  }

  return {
    spent: safeSpent,
    budget: safeBudget,
    percentage,
    cappedPercentage,
    remaining,
    status,
  }
}

/**
 * Validate a transaction object before persistence.
 * Returns { valid, errors, message }.
 */
export function validateTransaction(transaction) {
  const errors = {}

  if (!transaction || typeof transaction !== 'object') {
    return {
      valid: false,
      errors: { form: 'Transaction data is required.' },
      message: 'Transaction data is required.',
    }
  }

  if (transaction.type !== 'income' && transaction.type !== 'expense') {
    errors.type = 'Transaction type must be income or expense.'
  }

  const categoryId = transaction.categoryId ?? transaction.category_id
  if (!categoryId || String(categoryId).trim() === '') {
    errors.categoryId = 'Please select a category.'
  }

  const amount = Number(transaction.amount)
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Amount must be a positive number greater than zero.'
  }

  const description = String(transaction.description ?? '').trim()
  if (!description) {
    errors.description = 'Description is required.'
  } else if (description.length > 200) {
    errors.description = 'Description must be 200 characters or fewer.'
  }

  const rawDate = transaction.transactionDate ?? transaction.transaction_date
  const parsedDate = parseIsoDateParts(rawDate)
  if (!parsedDate) {
    errors.transactionDate = 'Enter a valid transaction date (YYYY-MM-DD).'
  }

  const isRecurring = Boolean(transaction.isRecurring ?? transaction.is_recurring ?? false)
  if (isRecurring) {
    const rawNextDate = transaction.nextRecurringDate ?? transaction.next_recurring_date
    const parsedNext = parseIsoDateParts(rawNextDate)
    if (!parsedNext) {
      errors.nextRecurringDate = 'Enter a valid next recurring date (YYYY-MM-DD).'
    } else if (parsedDate && formatIsoDate(parsedNext) <= formatIsoDate(parsedDate)) {
      errors.nextRecurringDate = 'Next recurring date must be after the transaction date.'
    }
  }

  const firstError = Object.values(errors)[0] ?? null
  return {
    valid: Object.keys(errors).length === 0,
    errors,
    message: firstError,
  }
}

/**
 * Compute the next monthly recurring date (YYYY-MM-DD) from a date string or Date,
 * clamping end-of-month dates (e.g. Jan 31 -> Feb 28/29).
 */
export function getNextRecurringDate(date) {
  const parts = parseIsoDateParts(date)
  if (!parts) return null

  const nextMonth = parts.month === 12 ? 1 : parts.month + 1
  const nextYear = parts.month === 12 ? parts.year + 1 : parts.year
  const maxDayInNextMonth = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate()
  const clampedDay = Math.min(parts.day, maxDayInNextMonth)

  return formatIsoDate({
    year: nextYear,
    month: nextMonth,
    day: clampedDay,
  })
}

/**
 * Resolve start/end ISO date bounds and budget month key for a dashboard period filter.
 */
export function getPeriodDateRange(period, customStart = '', customEnd = '', referenceDate = new Date()) {
  const year = referenceDate.getFullYear()
  const month = referenceDate.getMonth() + 1

  if (period === 'last-month') {
    const targetMonth = month === 1 ? 12 : month - 1
    const targetYear = month === 1 ? year - 1 : year
    const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate()
    const startDate = formatIsoDate({ year: targetYear, month: targetMonth, day: 1 })
    const endDate = formatIsoDate({ year: targetYear, month: targetMonth, day: lastDay })

    return {
      startDate,
      endDate,
      budgetMonth: startDate,
      label: new Date(Date.UTC(targetYear, targetMonth - 1, 1)).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
    }
  }

  if (period === 'custom') {
    const startParts = parseIsoDateParts(customStart)
    const endParts = parseIsoDateParts(customEnd)
    const validRange =
      startParts &&
      endParts &&
      formatIsoDate(startParts) <= formatIsoDate(endParts)

    const startDate = validRange
      ? formatIsoDate(startParts)
      : formatIsoDate({ year, month, day: 1 })
    const endDate = validRange
      ? formatIsoDate(endParts)
      : formatIsoDate({
          year,
          month,
          day: new Date(Date.UTC(year, month, 0)).getUTCDate(),
        })

    const budgetParts = parseIsoDateParts(endDate)
    const budgetMonth = formatIsoDate({
      year: budgetParts.year,
      month: budgetParts.month,
      day: 1,
    })

    return {
      startDate,
      endDate,
      budgetMonth,
      label: `${startDate} to ${endDate}`,
    }
  }

  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const startDate = formatIsoDate({ year, month, day: 1 })
  const endDate = formatIsoDate({ year, month, day: lastDay })

  return {
    startDate,
    endDate,
    budgetMonth: startDate,
    label: new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }),
  }
}

/**
 * Group expense transactions by category with totals and percentage share.
 */
export function calculateExpenseBreakdown(transactions) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return []
  }

  const grouped = new Map()
  let totalExpenses = 0

  for (const tx of transactions) {
    if (!tx || tx.type !== 'expense') continue
    const amount = Number(tx.amount)
    if (!Number.isFinite(amount) || amount <= 0) continue

    totalExpenses += amount
    const categoryId = tx.category_id ?? tx.category?.id ?? 'uncategorized'
    const existing = grouped.get(categoryId) ?? {
      categoryId,
      name: tx.category?.name ?? 'Uncategorized',
      color: tx.category?.color ?? '#64748b',
      amount: 0,
      count: 0,
    }

    existing.amount = roundCurrency(existing.amount + amount)
    existing.count += 1
    grouped.set(categoryId, existing)
  }

  const safeTotal = roundCurrency(totalExpenses)
  return Array.from(grouped.values())
    .map((item) => ({
      ...item,
      percentage: safeTotal > 0 ? Math.round((item.amount / safeTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
}

/**
 * Build chart series for the filtered period.
 * Uses monthly buckets when the range spans multiple months, or weekly buckets within a single month.
 */
export function calculateSpendingChartSeries(transactions, startDate, endDate) {
  const startParts = parseIsoDateParts(startDate)
  const endParts = parseIsoDateParts(endDate)
  if (!startParts || !endParts) return { granularity: 'month', points: [] }

  const sameMonth =
    startParts.year === endParts.year && startParts.month === endParts.month

  if (sameMonth) {
    const daysInMonth = new Date(Date.UTC(startParts.year, startParts.month, 0)).getUTCDate()
    const buckets = [
      { key: 'w1', label: 'Days 1–7', minDay: 1, maxDay: 7, income: 0, expenses: 0 },
      { key: 'w2', label: 'Days 8–14', minDay: 8, maxDay: 14, income: 0, expenses: 0 },
      { key: 'w3', label: 'Days 15–21', minDay: 15, maxDay: 21, income: 0, expenses: 0 },
      { key: 'w4', label: `Days 22–${daysInMonth}`, minDay: 22, maxDay: daysInMonth, income: 0, expenses: 0 },
    ]

    for (const tx of transactions ?? []) {
      const parts = parseIsoDateParts(tx?.transaction_date)
      const amount = Number(tx?.amount)
      if (!parts || !Number.isFinite(amount) || amount <= 0) continue

      const bucket = buckets.find((b) => parts.day >= b.minDay && parts.day <= b.maxDay)
      if (!bucket) continue

      if (tx.type === 'income') bucket.income = roundCurrency(bucket.income + amount)
      if (tx.type === 'expense') bucket.expenses = roundCurrency(bucket.expenses + amount)
    }

    return { granularity: 'week', points: buckets }
  }

  const monthMap = new Map()
  let cursorYear = startParts.year
  let cursorMonth = startParts.month

  while (
    cursorYear < endParts.year ||
    (cursorYear === endParts.year && cursorMonth <= endParts.month)
  ) {
    const key = `${cursorYear}-${String(cursorMonth).padStart(2, '0')}`
    const label = new Date(Date.UTC(cursorYear, cursorMonth - 1, 1)).toLocaleDateString('en-US', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    })
    monthMap.set(key, { key, label, income: 0, expenses: 0 })

    cursorMonth += 1
    if (cursorMonth > 12) {
      cursorMonth = 1
      cursorYear += 1
    }
  }

  for (const tx of transactions ?? []) {
    const parts = parseIsoDateParts(tx?.transaction_date)
    const amount = Number(tx?.amount)
    if (!parts || !Number.isFinite(amount) || amount <= 0) continue

    const key = `${parts.year}-${String(parts.month).padStart(2, '0')}`
    const bucket = monthMap.get(key)
    if (!bucket) continue

    if (tx.type === 'income') bucket.income = roundCurrency(bucket.income + amount)
    if (tx.type === 'expense') bucket.expenses = roundCurrency(bucket.expenses + amount)
  }

  return { granularity: 'month', points: Array.from(monthMap.values()) }
}

function escapeCsvCell(value) {
  const text = value === null || value === undefined ? '' : String(value)
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

/**
 * Format transactions into an RFC 4180 CSV string with headers.
 */
export function transactionsToCsv(transactions) {
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return ''
  }

  const headers = [
    'Date',
    'Description',
    'Type',
    'Category',
    'Amount',
    'Recurring',
    'Next Recurring Date',
  ]

  const rows = transactions.map((tx) => [
    escapeCsvCell(tx?.transaction_date ?? ''),
    escapeCsvCell(tx?.description ?? ''),
    escapeCsvCell(tx?.type ?? ''),
    escapeCsvCell(tx?.category?.name ?? 'Uncategorized'),
    escapeCsvCell(
      Number.isFinite(Number(tx?.amount)) ? Number(tx.amount).toFixed(2) : '0.00',
    ),
    escapeCsvCell(tx?.is_recurring ? 'Yes' : 'No'),
    escapeCsvCell(tx?.is_recurring ? tx?.next_recurring_date ?? '' : ''),
  ])

  return [headers.join(','), ...rows.map((row) => row.join(','))].join('\r\n')
}

