import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createFinanceService } from '../src/services/financeServiceCore.js'

function createMockSupabase({
  authUser = null,
  profiles = [],
  categories = [],
  transactions = [],
  budgets = [],
  tableError = null,
}) {
  const state = {
    authUser,
    profiles: [...profiles],
    categories: [...categories],
    transactions: [...transactions],
    budgets: [...budgets],
    nextId: 100,
  }

  function makeQuery(table) {
    const filters = []
    let operation = 'select'
    let payload = null
    let sortList = []
    let singleMode = null
    let limitCount = null

    const execute = async () => {
      if (tableError) {
        return { data: null, error: tableError }
      }

      let rows = state[table]

      if (operation === 'insert') {
        const items = Array.isArray(payload) ? payload : [payload]
        const inserted = items.map((item) => ({
          id: item.id ?? `${table}-${++state.nextId}`,
          created_at: '2026-12-08T00:00:00Z',
          updated_at: '2026-12-08T00:00:00Z',
          ...item,
        }))
        state[table].push(...inserted)
        rows = inserted
      } else if (operation === 'upsert') {
        const items = Array.isArray(payload) ? payload : [payload]
        const resultRows = []
        for (const item of items) {
          const idx = state[table].findIndex((r) => {
            if (table === 'profiles') return r.id === item.id
            if (table === 'budgets') {
              return (
                r.user_id === item.user_id &&
                r.category_id === item.category_id &&
                r.month === item.month
              )
            }
            return r.user_id === item.user_id && r.name === item.name && r.type === item.type
          })
          if (idx >= 0) {
            state[table][idx] = { ...state[table][idx], ...item }
            resultRows.push(state[table][idx])
          } else {
            const created = { id: item.id ?? `${table}-${++state.nextId}`, ...item }
            state[table].push(created)
            resultRows.push(created)
          }
        }
        rows = resultRows
      } else {
        let matched = rows.filter((row) =>
          filters.every(({ type, col, val }) => {
            if (type === 'eq') return row[col] === val
            if (type === 'gte') return row[col] >= val
            if (type === 'lte') return row[col] <= val
            if (type === 'ilike') {
              const needle = String(val).replace(/%/g, '').toLowerCase()
              return String(row[col] ?? '').toLowerCase().includes(needle)
            }
            return true
          }),
        )

        if (operation === 'update') {
          matched = matched.map((row) => {
            Object.assign(row, payload)
            return row
          })
        } else if (operation === 'delete') {
          const ids = new Set(matched.map((r) => r.id))
          state[table] = state[table].filter((r) => !ids.has(r.id))
        } else {
          for (const { col, ascending } of [...sortList].reverse()) {
            matched = [...matched].sort((a, b) =>
              ascending
                ? String(a[col] ?? '').localeCompare(String(b[col] ?? ''))
                : String(b[col] ?? '').localeCompare(String(a[col] ?? '')),
            )
          }
          if (limitCount !== null) matched = matched.slice(0, limitCount)
        }

        rows = matched
      }

      if (table === 'transactions' || table === 'budgets') {
        rows = rows.map((row) => ({
          ...row,
          category: state.categories.find((c) => c.id === row.category_id) ?? null,
        }))
      }

      if (singleMode === 'single') {
        return rows.length === 1
          ? { data: rows[0], error: null }
          : { data: null, error: { message: 'Expected single row' } }
      }
      if (singleMode === 'maybeSingle') {
        return { data: rows[0] ?? null, error: null }
      }
      return { data: rows, error: null }
    }

    const builder = {
      select() {
        return builder
      },
      insert(data) {
        operation = 'insert'
        payload = data
        return builder
      },
      upsert(data) {
        operation = 'upsert'
        payload = data
        return builder
      },
      update(data) {
        operation = 'update'
        payload = data
        return builder
      },
      delete() {
        operation = 'delete'
        return builder
      },
      eq(col, val) {
        filters.push({ type: 'eq', col, val })
        return builder
      },
      gte(col, val) {
        filters.push({ type: 'gte', col, val })
        return builder
      },
      lte(col, val) {
        filters.push({ type: 'lte', col, val })
        return builder
      },
      ilike(col, val) {
        filters.push({ type: 'ilike', col, val })
        return builder
      },
      order(col, { ascending = true } = {}) {
        sortList.push({ col, ascending })
        return builder
      },
      limit(count) {
        limitCount = count
        return builder
      },
      single() {
        singleMode = 'single'
        return execute()
      },
      maybeSingle() {
        singleMode = 'maybeSingle'
        return execute()
      },
      then(resolve, reject) {
        return execute().then(resolve, reject)
      },
    }

    return builder
  }

  return {
    state,
    auth: {
      async getUser() {
        return { data: { user: state.authUser }, error: null }
      },
    },
    from(table) {
      return makeQuery(table)
    },
  }
}

describe('financeService ownership and CRUD guards', () => {
  const user1Categories = [
    { id: 'cat-u1-exp', user_id: 'user-1', name: 'Groceries', type: 'expense', color: '#ea580c' },
    { id: 'cat-u1-inc', user_id: 'user-1', name: 'Salary', type: 'income', color: '#16a34a' },
  ]
  const user2Categories = [
    { id: 'cat-u2-exp', user_id: 'user-2', name: 'Private Cat', type: 'expense', color: '#dc2626' },
  ]
  const initialTransactions = [
    {
      id: 'tx-u1',
      user_id: 'user-1',
      category_id: 'cat-u1-exp',
      type: 'expense',
      amount: 45,
      description: 'Groceries',
      transaction_date: '2026-12-05',
      is_recurring: false,
      next_recurring_date: null,
    },
    {
      id: 'tx-u2',
      user_id: 'user-2',
      category_id: 'cat-u2-exp',
      type: 'expense',
      amount: 200,
      description: 'Other User Secret Expense',
      transaction_date: '2026-12-06',
      is_recurring: false,
      next_recurring_date: null,
    },
  ]

  it('rejects unauthenticated access', async () => {
    const service = createFinanceService(createMockSupabase({ authUser: null }))
    await assert.rejects(() => service.fetchTransactions(), /must be signed in/i)
  })

  it('fetches only the authenticated user transactions', async () => {
    const client = createMockSupabase({
      authUser: { id: 'user-1' },
      categories: [...user1Categories, ...user2Categories],
      transactions: initialTransactions,
    })
    const service = createFinanceService(client)

    const rows = await service.fetchTransactions()
    assert.equal(rows.length, 1)
    assert.equal(rows[0].id, 'tx-u1')
  })

  it('blocks creating a transaction with another user category or mismatched type', async () => {
    const client = createMockSupabase({
      authUser: { id: 'user-1' },
      categories: [...user1Categories, ...user2Categories],
      transactions: initialTransactions,
    })
    const service = createFinanceService(client)

    await assert.rejects(
      () =>
        service.createTransaction({
          type: 'expense',
          categoryId: 'cat-u2-exp',
          amount: 50,
          description: 'Cross-user probe',
          transactionDate: '2026-12-08',
        }),
      /not found for your account/i,
    )

    await assert.rejects(
      () =>
        service.createTransaction({
          type: 'expense',
          categoryId: 'cat-u1-inc',
          amount: 50,
          description: 'Type mismatch',
          transactionDate: '2026-12-08',
        }),
      /does not match transaction type/i,
    )
  })

  it('supports create, update, and delete only on owned transactions', async () => {
    const client = createMockSupabase({
      authUser: { id: 'user-1' },
      categories: [...user1Categories, ...user2Categories],
      transactions: initialTransactions,
    })
    const service = createFinanceService(client)

    const created = await service.createTransaction({
      type: 'expense',
      categoryId: 'cat-u1-exp',
      amount: 75.5,
      description: 'Farmers Market',
      transactionDate: '2026-12-08',
      isRecurring: true,
      nextRecurringDate: '2027-01-08',
    })
    assert.equal(created.user_id, 'user-1')
    assert.equal(created.is_recurring, true)

    const updated = await service.updateTransaction(created.id, {
      amount: 80,
      description: 'Organic Farmers Market',
    })
    assert.equal(updated.amount, 80)

    // Cannot update or delete another user's transaction
    await assert.rejects(
      () => service.updateTransaction('tx-u2', { amount: 1 }),
      /not found/i,
    )
    await assert.rejects(() => service.deleteTransaction('tx-u2'), /not found/i)

    const deleted = await service.deleteTransaction(created.id)
    assert.equal(deleted.id, created.id)
  })

  it('provisions a missing profile row on fetchProfile and surfaces schema-cache errors clearly', async () => {
    const client = createMockSupabase({
      authUser: {
        id: 'user-1',
        email: 'user1@fintrack.app',
        user_metadata: { full_name: 'Alex Rivera' },
      },
      profiles: [],
    })
    const service = createFinanceService(client)

    const profile = await service.fetchProfile()
    assert.equal(profile.id, 'user-1')
    assert.equal(profile.full_name, 'Alex Rivera')
    assert.equal(client.state.profiles.length, 1)

    const brokenService = createFinanceService(
      createMockSupabase({
        authUser: { id: 'user-1', email: 'user1@fintrack.app' },
        tableError: {
          code: 'PGRST205',
          message: "Could not find the table 'public.profiles' in the schema cache",
        },
      }),
    )

    await assert.rejects(
      () => brokenService.fetchProfile(),
      /supabase\/fix_database\.sql/i,
    )
  })

  it('creates starter and inline categories for the authenticated user', async () => {
    const client = createMockSupabase({
      authUser: { id: 'user-1', email: 'user1@fintrack.app' },
      categories: [],
    })
    const service = createFinanceService(client)

    const starters = await service.ensureStarterCategories()
    assert.equal(starters.length, 8)
    assert.ok(starters.every((cat) => cat.user_id === 'user-1'))

    const custom = await service.createCategory({
      name: 'Pet Care',
      type: 'expense',
      color: '#2563eb',
    })
    assert.equal(custom.name, 'Pet Care')
    assert.equal(custom.user_id, 'user-1')
  })
})
