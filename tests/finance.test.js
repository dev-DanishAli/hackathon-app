import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  calculateBudgetUtilization,
  calculateExpenseBreakdown,
  calculateSpendingChartSeries,
  calculateTotals,
  getNextRecurringDate,
  getPeriodDateRange,
  transactionsToCsv,
  validateTransaction,
} from '../src/lib/finance.js'

describe('calculateTotals', () => {
  it('sums income and expenses and computes net balance and net savings', () => {
    const result = calculateTotals([
      { type: 'income', amount: 5200.25 },
      { type: 'income', amount: 800.1 },
      { type: 'expense', amount: 1650.0 },
      { type: 'expense', amount: 349.85 },
    ])

    assert.deepEqual(result, {
      totalIncome: 6000.35,
      totalExpenses: 1999.85,
      netBalance: 4000.5,
      netSavings: 4000.5,
    })
  })

  it('ignores non-positive or malformed transactions safely', () => {
    const result = calculateTotals([
      { type: 'income', amount: 100 },
      { type: 'expense', amount: -50 },
      { type: 'expense', amount: 0 },
      { type: 'expense', amount: 'not-a-number' },
      null,
    ])

    assert.deepEqual(result, {
      totalIncome: 100,
      totalExpenses: 0,
      netBalance: 100,
      netSavings: 100,
    })
  })

  it('returns zeroes for empty input', () => {
    assert.deepEqual(calculateTotals([]), {
      totalIncome: 0,
      totalExpenses: 0,
      netBalance: 0,
      netSavings: 0,
    })
  })
})

describe('calculateBudgetUtilization', () => {
  it('classifies <80% as normal (79%)', () => {
    const res = calculateBudgetUtilization(79, 100)
    assert.equal(res.percentage, 79)
    assert.equal(res.status, 'normal')
    assert.equal(res.remaining, 21)
  })

  it('classifies 80% to <100% as warning (80% and 99%)', () => {
    const at80 = calculateBudgetUtilization(80, 100)
    assert.equal(at80.percentage, 80)
    assert.equal(at80.status, 'warning')

    const at99 = calculateBudgetUtilization(99, 100)
    assert.equal(at99.percentage, 99)
    assert.equal(at99.status, 'warning')
  })

  it('classifies 100% and above as over-budget', () => {
    const at100 = calculateBudgetUtilization(100, 100)
    assert.equal(at100.percentage, 100)
    assert.equal(at100.status, 'over-budget')
    assert.equal(at100.remaining, 0)

    const over = calculateBudgetUtilization(125, 100)
    assert.equal(over.percentage, 125)
    assert.equal(over.cappedPercentage, 100)
    assert.equal(over.status, 'over-budget')
    assert.equal(over.remaining, -25)
  })

  it('handles zero or invalid budgets without division errors', () => {
    const zeroBudget = calculateBudgetUtilization(250, 0)
    assert.equal(zeroBudget.percentage, 0)
    assert.equal(zeroBudget.cappedPercentage, 0)
    assert.equal(zeroBudget.remaining, 0)
    assert.equal(zeroBudget.status, 'normal')
    assert.equal(Number.isNaN(zeroBudget.percentage), false)
  })
})

describe('validateTransaction', () => {
  it('accepts valid non-recurring and recurring transactions', () => {
    const standard = validateTransaction({
      type: 'expense',
      categoryId: 'cat-1',
      amount: 42.5,
      description: 'Groceries',
      transactionDate: '2026-12-08',
    })
    assert.equal(standard.valid, true)

    const recurring = validateTransaction({
      type: 'income',
      categoryId: 'cat-2',
      amount: 5000,
      description: 'Monthly Salary',
      transactionDate: '2026-12-01',
      isRecurring: true,
      nextRecurringDate: '2027-01-01',
    })
    assert.equal(recurring.valid, true)
  })

  it('rejects negative, zero, and non-numeric amounts', () => {
    for (const badAmount of [-10, 0, '', 'abc', NaN]) {
      const res = validateTransaction({
        type: 'expense',
        categoryId: 'cat-1',
        amount: badAmount,
        description: 'Coffee',
        transactionDate: '2026-12-08',
      })
      assert.equal(res.valid, false)
      assert.ok(res.errors.amount)
    }
  })

  it('rejects invalid calendar dates and invalid recurring dates', () => {
    const invalidCalendar = validateTransaction({
      type: 'expense',
      categoryId: 'cat-1',
      amount: 15,
      description: 'Lunch',
      transactionDate: '2026-02-30',
    })
    assert.equal(invalidCalendar.valid, false)
    assert.ok(invalidCalendar.errors.transactionDate)

    const recurringBefore = validateTransaction({
      type: 'expense',
      categoryId: 'cat-1',
      amount: 15,
      description: 'Subscription',
      transactionDate: '2026-12-08',
      isRecurring: true,
      nextRecurringDate: '2026-12-08',
    })
    assert.equal(recurringBefore.valid, false)
    assert.ok(recurringBefore.errors.nextRecurringDate)
  })

  it('rejects missing required fields', () => {
    const missing = validateTransaction({
      type: 'expense',
      categoryId: '',
      amount: 20,
      description: '   ',
      transactionDate: '',
    })
    assert.equal(missing.valid, false)
    assert.ok(missing.errors.categoryId)
    assert.ok(missing.errors.description)
    assert.ok(missing.errors.transactionDate)
  })
})

describe('getNextRecurringDate', () => {
  it('advances one calendar month with end-of-month clamping and year rollover', () => {
    assert.equal(getNextRecurringDate('2026-12-08'), '2027-01-08')
    assert.equal(getNextRecurringDate('2026-01-31'), '2026-02-28')
    assert.equal(getNextRecurringDate('2024-01-31'), '2024-02-29')
  })

  it('returns null for invalid dates', () => {
    assert.equal(getNextRecurringDate('not-a-date'), null)
    assert.equal(getNextRecurringDate('2026-02-31'), null)
  })
})

describe('dashboard aggregations and CSV export', () => {
  it('computes expense breakdown, chart series, and period ranges', () => {
    const txs = [
      {
        type: 'expense',
        amount: 300,
        category_id: 'c1',
        transaction_date: '2026-11-10',
        category: { id: 'c1', name: 'Groceries', color: '#ea580c' },
      },
      {
        type: 'expense',
        amount: 100,
        category_id: 'c2',
        transaction_date: '2026-12-05',
        category: { id: 'c2', name: 'Transit', color: '#0891b2' },
      },
    ]

    const breakdown = calculateExpenseBreakdown(txs)
    assert.equal(breakdown[0].name, 'Groceries')
    assert.equal(breakdown[0].percentage, 75)

    const series = calculateSpendingChartSeries(txs, '2026-11-01', '2026-12-31')
    assert.equal(series.granularity, 'month')
    assert.equal(series.points.length, 2)

    const range = getPeriodDateRange('last-month', '', '', new Date(2026, 0, 10))
    assert.equal(range.startDate, '2025-12-01')
    assert.equal(range.endDate, '2025-12-31')
  })

  it('formats CSV output and handles empty datasets', () => {
    assert.equal(transactionsToCsv([]), '')

    const csv = transactionsToCsv([
      {
        transaction_date: '2026-12-08',
        description: 'Coffee, "Espresso" & Pastry',
        type: 'expense',
        category: { name: 'Dining Out' },
        amount: 12.5,
        is_recurring: false,
      },
    ])

    const lines = csv.split('\r\n')
    assert.equal(lines[0], 'Date,Description,Type,Category,Amount,Recurring,Next Recurring Date')
    assert.equal(
      lines[1],
      '2026-12-08,"Coffee, ""Espresso"" & Pastry",expense,Dining Out,12.50,No,',
    )
  })
})
