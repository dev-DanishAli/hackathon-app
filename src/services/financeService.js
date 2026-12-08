import { supabase } from '../lib/supabase'
import { createFinanceService } from './financeServiceCore'

const service = createFinanceService(supabase)

export const {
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
} = service
