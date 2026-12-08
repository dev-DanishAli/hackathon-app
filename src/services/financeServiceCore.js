import { validateTransaction } from '../lib/finance.js'

const TRANSACTION_SELECT =
  'id, user_id, category_id, type, amount, description, notes, transaction_date, is_recurring, next_recurring_date, created_at, updated_at, category:categories(id, name, type, color, icon)'

const BUDGET_SELECT =
  'id, user_id, category_id, month, limit_amount, created_at, updated_at, category:categories(id, name, type, color, icon)'

const DEFAULT_STARTER_CATEGORIES = [
  { name: 'Salary', type: 'income', color: '#16a34a', icon: 'briefcase' },
  { name: 'Freelance', type: 'income', color: '#15803d', icon: 'sparkles' },
  { name: 'Housing & Rent', type: 'expense', color: '#dc2626', icon: 'home' },
  { name: 'Groceries', type: 'expense', color: '#ea580c', icon: 'shopping-cart' },
  { name: 'Dining Out', type: 'expense', color: '#d97706', icon: 'utensils' },
  { name: 'Utilities', type: 'expense', color: '#2563eb', icon: 'zap' },
  { name: 'Transit', type: 'expense', color: '#0891b2', icon: 'bus' },
  { name: 'Subscriptions', type: 'expense', color: '#7c3aed', icon: 'repeat' },
]

function formatSupabaseError(action, error) {
  const message = error?.message || 'Unexpected database error.'
  const code = error?.code || ''

  if (
    code === 'PGRST205' ||
    code === 'PGRST200' ||
    /schema cache/i.test(message) ||
    /could not find the table/i.test(message)
  ) {
    return `${action}: Supabase tables or relationships are missing from the schema cache. Run supabase/fix_database.sql in your Supabase SQL Editor.`
  }

  if (code === '42501') {
    return `${action}: Permission denied by database security policy.`
  }

  return `${action}: ${message}`
}

export function createFinanceService(supabase) {
  async function requireAuthenticatedUser() {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()

    if (error) {
      throw new Error(`Authentication check failed: ${error.message}`)
    }

    if (!user) {
      throw new Error('You must be signed in to access financial data.')
    }

    return user
  }

  async function requireAuthenticatedUserId() {
    const user = await requireAuthenticatedUser()
    return user.id
  }

  async function assertOwnedCategory(userId, categoryId, expectedType) {
    if (!categoryId) {
      throw new Error('A category is required.')
    }

    const { data: category, error } = await supabase
      .from('categories')
      .select('id, type')
      .eq('id', categoryId)
      .eq('user_id', userId)
      .maybeSingle()

    if (error) {
      throw new Error(formatSupabaseError('Failed to verify category ownership', error))
    }

    if (!category) {
      throw new Error('Selected category was not found for your account.')
    }

    if (expectedType && category.type !== expectedType) {
      throw new Error(
        `Category type (${category.type}) does not match transaction type (${expectedType}).`,
      )
    }

    return category
  }

  function normalizeTransactionPayload(payload, isPartial = false) {
    const record = {}

    if (!isPartial || payload.type !== undefined) {
      if (payload.type !== 'income' && payload.type !== 'expense') {
        throw new Error('Transaction type must be either "income" or "expense".')
      }
      record.type = payload.type
    }

    if (!isPartial || payload.categoryId !== undefined || payload.category_id !== undefined) {
      const categoryId = payload.categoryId ?? payload.category_id
      if (!categoryId) {
        throw new Error('Transaction category is required.')
      }
      record.category_id = categoryId
    }

    if (!isPartial || payload.amount !== undefined) {
      const numericAmount = Number(payload.amount)
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        throw new Error('Transaction amount must be greater than zero.')
      }
      record.amount = Number(numericAmount.toFixed(2))
    }

    if (!isPartial || payload.description !== undefined) {
      const description = String(payload.description ?? '').trim()
      if (!description) {
        throw new Error('Transaction description is required.')
      }
      record.description = description
    }

    if (payload.notes !== undefined) {
      const trimmedNotes = payload.notes === null ? null : String(payload.notes).trim()
      record.notes = trimmedNotes || null
    }

    if (
      !isPartial ||
      payload.transactionDate !== undefined ||
      payload.transaction_date !== undefined
    ) {
      const transactionDate = payload.transactionDate ?? payload.transaction_date
      if (!transactionDate) {
        throw new Error('Transaction date is required.')
      }
      record.transaction_date = transactionDate
    }

    if (
      !isPartial ||
      payload.isRecurring !== undefined ||
      payload.is_recurring !== undefined
    ) {
      const isRecurring = Boolean(payload.isRecurring ?? payload.is_recurring ?? false)
      const nextRecurringDate =
        payload.nextRecurringDate ?? payload.next_recurring_date ?? null

      if (isRecurring && !nextRecurringDate) {
        throw new Error('Next recurring date is required when recurring is enabled.')
      }

      record.is_recurring = isRecurring
      record.next_recurring_date = isRecurring ? nextRecurringDate : null
    } else if (
      payload.nextRecurringDate !== undefined ||
      payload.next_recurring_date !== undefined
    ) {
      record.next_recurring_date =
        payload.nextRecurringDate ?? payload.next_recurring_date ?? null
    }

    if (!isPartial) {
      const check = validateTransaction(payload)
      if (!check.valid) {
        throw new Error(check.message || 'Invalid transaction data.')
      }
    }

    return record
  }

  async function fetchProfile() {
    const user = await requireAuthenticatedUser()

    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, currency, created_at, updated_at')
      .eq('id', user.id)
      .maybeSingle()

    if (error) {
      throw new Error(formatSupabaseError('Failed to fetch profile', error))
    }

    if (data) {
      return data
    }

    const fallbackName =
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name.trim() || null
        : null

    const { data: created, error: createError } = await supabase
      .from('profiles')
      .upsert(
        {
          id: user.id,
          email: user.email ?? '',
          full_name: fallbackName,
        },
        { onConflict: 'id' },
      )
      .select('id, email, full_name, currency, created_at, updated_at')
      .single()

    if (createError) {
      throw new Error(formatSupabaseError('Failed to initialize profile', createError))
    }

    return created
  }

  async function fetchCategories({ type } = {}) {
    const userId = await requireAuthenticatedUserId()

    let query = supabase
      .from('categories')
      .select('id, user_id, name, type, color, icon, created_at, updated_at')
      .eq('user_id', userId)
      .order('type', { ascending: true })
      .order('name', { ascending: true })

    if (type) {
      query = query.eq('type', type)
    }

    const { data, error } = await query
    if (error) {
      throw new Error(formatSupabaseError('Failed to fetch categories', error))
    }

    return data ?? []
  }

  async function ensureStarterCategories() {
    const userId = await requireAuthenticatedUserId()
    const existing = await fetchCategories()

    if (existing.length > 0) {
      return existing
    }

    const rows = DEFAULT_STARTER_CATEGORIES.map((category) => ({
      ...category,
      user_id: userId,
    }))

    const { error: insertError } = await supabase
      .from('categories')
      .insert(rows)

    if (insertError && insertError.code !== '23505') {
      throw new Error(
        formatSupabaseError('Failed to create starter categories', insertError),
      )
    }

    return fetchCategories()
  }

  async function createCategory({ name, type, color, icon = 'wallet' }) {
    const userId = await requireAuthenticatedUserId()
    const trimmedName = String(name ?? '').trim()

    if (!trimmedName || trimmedName.length > 60) {
      throw new Error('Category name must be between 1 and 60 characters.')
    }

    if (type !== 'income' && type !== 'expense') {
      throw new Error('Category type must be either "income" or "expense".')
    }

    const resolvedColor =
      color && /^#[0-9a-fA-F]{6}$/.test(color)
        ? color
        : type === 'income'
          ? '#16a34a'
          : '#dc2626'

    const { data, error } = await supabase
      .from('categories')
      .insert({
        user_id: userId,
        name: trimmedName,
        type,
        color: resolvedColor,
        icon,
      })
      .select('id, user_id, name, type, color, icon, created_at, updated_at')
      .single()

    if (error) {
      if (error.code === '23505') {
        throw new Error(`A ${type} category named "${trimmedName}" already exists.`)
      }
      throw new Error(formatSupabaseError('Failed to create category', error))
    }

    return data
  }

  async function fetchTransactions(filters = {}) {
    const userId = await requireAuthenticatedUserId()
    const ascending = filters.sortOrder === 'asc'

    let query = supabase
      .from('transactions')
      .select(TRANSACTION_SELECT)
      .eq('user_id', userId)
      .order('transaction_date', { ascending })
      .order('created_at', { ascending })

    if (filters.type) {
      query = query.eq('type', filters.type)
    }

    if (filters.categoryId) {
      query = query.eq('category_id', filters.categoryId)
    }

    if (filters.startDate) {
      query = query.gte('transaction_date', filters.startDate)
    }

    if (filters.endDate) {
      query = query.lte('transaction_date', filters.endDate)
    }

    if (filters.search?.trim()) {
      query = query.ilike('description', `%${filters.search.trim()}%`)
    }

    const { data, error } = await query
    if (error) {
      throw new Error(formatSupabaseError('Failed to fetch transactions', error))
    }

    return data ?? []
  }

  async function fetchBudgets({ month } = {}) {
    const userId = await requireAuthenticatedUserId()

    let query = supabase
      .from('budgets')
      .select(BUDGET_SELECT)
      .eq('user_id', userId)
      .order('month', { ascending: false })

    if (month) {
      query = query.eq('month', month)
    }

    const { data, error } = await query
    if (error) {
      throw new Error(formatSupabaseError('Failed to fetch budgets', error))
    }

    return data ?? []
  }

  async function upsertBudget({ categoryId, month, limitAmount }) {
    const userId = await requireAuthenticatedUserId()
    const numericLimit = Number(limitAmount)

    if (!Number.isFinite(numericLimit) || numericLimit <= 0) {
      throw new Error('Budget limit must be greater than zero.')
    }

    if (!month || !/^\d{4}-\d{2}-01$/.test(month)) {
      throw new Error('Budget month must be formatted as YYYY-MM-01.')
    }

    await assertOwnedCategory(userId, categoryId, 'expense')

    const { data, error } = await supabase
      .from('budgets')
      .upsert(
        {
          user_id: userId,
          category_id: categoryId,
          month,
          limit_amount: Number(numericLimit.toFixed(2)),
        },
        { onConflict: 'user_id,category_id,month' },
      )
      .select(BUDGET_SELECT)
      .single()

    if (error) {
      throw new Error(formatSupabaseError('Failed to save budget', error))
    }

    return data
  }

  async function deleteBudget(budgetId) {
    if (!budgetId) {
      throw new Error('Budget ID is required.')
    }

    const userId = await requireAuthenticatedUserId()

    const { data, error } = await supabase
      .from('budgets')
      .delete()
      .eq('id', budgetId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      throw new Error(formatSupabaseError('Failed to delete budget', error))
    }

    if (!data) {
      throw new Error('Budget not found or you do not have permission to delete it.')
    }

    return data
  }

  async function createTransaction(payload) {
    const userId = await requireAuthenticatedUserId()
    const record = normalizeTransactionPayload(payload, false)

    await assertOwnedCategory(userId, record.category_id, record.type)

    const { data, error } = await supabase
      .from('transactions')
      .insert({ ...record, user_id: userId })
      .select(TRANSACTION_SELECT)
      .single()

    if (error) {
      throw new Error(formatSupabaseError('Failed to create transaction', error))
    }

    return data
  }

  async function updateTransaction(transactionId, updates) {
    if (!transactionId) {
      throw new Error('Transaction ID is required.')
    }

    const userId = await requireAuthenticatedUserId()
    const record = normalizeTransactionPayload(updates, true)

    if (Object.keys(record).length === 0) {
      throw new Error('No transaction fields provided to update.')
    }

    const { data: existing, error: existingError } = await supabase
      .from('transactions')
      .select(
        'id, category_id, type, amount, description, transaction_date, is_recurring, next_recurring_date',
      )
      .eq('id', transactionId)
      .eq('user_id', userId)
      .maybeSingle()

    if (existingError) {
      throw new Error(formatSupabaseError('Failed to load existing transaction', existingError))
    }
    if (!existing) {
      throw new Error('Transaction not found for your account.')
    }

    const merged = { ...existing, ...record }
    const check = validateTransaction(merged)
    if (!check.valid) {
      throw new Error(check.message || 'Invalid transaction update.')
    }

    await assertOwnedCategory(userId, merged.category_id, merged.type)

    const { data, error } = await supabase
      .from('transactions')
      .update(record)
      .eq('id', transactionId)
      .eq('user_id', userId)
      .select(TRANSACTION_SELECT)
      .maybeSingle()

    if (error) {
      throw new Error(formatSupabaseError('Failed to update transaction', error))
    }

    if (!data) {
      throw new Error('Transaction not found or you do not have permission to update it.')
    }

    return data
  }

  async function deleteTransaction(transactionId) {
    if (!transactionId) {
      throw new Error('Transaction ID is required.')
    }

    const userId = await requireAuthenticatedUserId()

    const { data, error } = await supabase
      .from('transactions')
      .delete()
      .eq('id', transactionId)
      .eq('user_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      throw new Error(formatSupabaseError('Failed to delete transaction', error))
    }

    if (!data) {
      throw new Error('Transaction not found or you do not have permission to delete it.')
    }

    return data
  }

  return {
    fetchProfile,
    fetchCategories,
    ensureStarterCategories,
    createCategory,
    fetchTransactions,
    fetchBudgets,
    upsertBudget,
    deleteBudget,
    createTransaction,
    updateTransaction,
    deleteTransaction,
  }
}
