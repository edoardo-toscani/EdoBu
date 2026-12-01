// Budgets (a monthly limit per group or category) and the savings goal.
import { useEffect, useState } from 'react'
import { categoryColour } from './categories'
import { fetchRange } from './data'
import { isSpending } from './dashboard'
import { currentMonth, monthRange } from './format'
import { groupColour } from './groups'
import { expandSplits } from './splits'
import { supabase } from './supabase'
import type { Budget, Category, Group, Transaction } from './types'

// --- Loading and saving -------------------------------------------------------

export async function fetchBudgets(): Promise<Budget[]> {
  const { data, error } = await supabase.from('budgets').select('id, group_id, category_id, amount')
  if (error) throw new Error(error.message)
  return (data as Budget[]).map((b) => ({ ...b, amount: Number(b.amount) }))
}

export type BudgetFields = { group_id: string | null; category_id: string | null; amount: number }

/** Saves a new budget (id null) or changes one. Returns an error sentence, or ''. */
export async function saveBudget(id: string | null, fields: BudgetFields): Promise<string> {
  const { error } = id
    ? await supabase.from('budgets').update(fields).eq('id', id)
    : await supabase.from('budgets').insert(fields)
  if (!error) return ''
  if (error.code === '23505') return 'That already has a budget. Edit the existing one instead.'
  return `${error.message}. Check your connection and try again.`
}

export async function deleteBudget(id: string): Promise<string> {
  const { error } = await supabase.from('budgets').delete().eq('id', id)
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** Savings goal as a fraction (0.2 = save 20% of income), or null if not set. */
export async function fetchSavingsGoal(): Promise<number | null> {
  const { data, error } = await supabase.from('user_settings').select('savings_goal_pct').maybeSingle()
  if (error) throw new Error(error.message)
  return data?.savings_goal_pct ? Number(data.savings_goal_pct) / 100 : null
}

/** Sets the goal (a percentage like 20) or clears it (null). Returns an error sentence, or ''. */
export async function saveSavingsGoal(percent: number | null): Promise<string> {
  const { error } = await supabase
    .from('user_settings')
    .upsert({ savings_goal_pct: percent, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** Budgets and goal, reloaded whenever `version` goes up. null while loading. */
export function useBudgets(version: number) {
  const [budgets, setBudgets] = useState<Budget[] | null>(null)
  const [goal, setGoal] = useState<number | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    Promise.all([fetchBudgets(), fetchSavingsGoal()])
      .then(([b, g]) => {
        if (cancelled) return
        setBudgets(b)
        setGoal(g)
        setError('')
      })
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [version])
  return { budgets, goal, error }
}

// --- How each budget is doing -------------------------------------------------

export type BudgetState = 'ok' | 'close' | 'over' // close = 90% or more

export type BudgetStatus = {
  budget: Budget
  name: string
  colour: string
  category?: Category // for category budgets (icon badge)
  spent: number
  share: number // spent ÷ limit (1 = exactly at the limit)
  state: BudgetState
  entries: Transaction[] // the spending that counts towards it, for drill-downs
}

const CLOSE_AT = 0.9

/**
 * How every budget is doing, given a month's spending entries (split parts on their
 * own). A group budget counts every category in that group. Fullest budgets first.
 */
export function budgetStatuses(
  budgets: Budget[],
  spending: Transaction[],
  categories: Category[],
  groups: Group[],
): BudgetStatus[] {
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const groupById = new Map(groups.map((g) => [g.id, g]))

  return budgets
    .flatMap((budget): BudgetStatus[] => {
      const category = budget.category_id ? categoryById.get(budget.category_id) : undefined
      const group = budget.group_id ? groupById.get(budget.group_id) : undefined
      if (!category && !group) return [] // its group/category no longer exists
      const entries = spending.filter((e) => {
        if (!e.category_id) return false
        if (category) return e.category_id === category.id
        return categoryById.get(e.category_id)?.group_id === group!.id
      })
      const spent = entries.reduce((sum, e) => sum + Math.round(e.amount * 100), 0) / 100
      const share = spent / budget.amount
      return [
        {
          budget,
          name: category?.name ?? group!.name,
          colour: category ? categoryColour(category) : groupColour(group),
          category,
          spent,
          share,
          state: share > 1 ? 'over' : share >= CLOSE_AT ? 'close' : 'ok',
          entries,
        },
      ]
    })
    .sort((a, b) => b.share - a.share)
}

/** Spending entries that count towards budgets: money out, split parts on their own. */
export function spendingEntries(transactions: Transaction[], categories: Category[]): Transaction[] {
  const byId = new Map(categories.map((c) => [c.id, c]))
  return expandSplits(transactions).filter((t) => isSpending(t, byId))
}

/**
 * After saving: if a budget touching these categories is now close or over this
 * month, a short sentence to add to the confirmation ("Food out at 92% of budget").
 */
export async function budgetWarning(categoryIds: string[], categories: Category[], groups: Group[]): Promise<string> {
  const budgets = await fetchBudgets()
  if (budgets.length === 0 || categoryIds.length === 0) return ''
  const { start, end } = monthRange(currentMonth())
  const spending = spendingEntries(await fetchRange(start, end), categories)
  const touched = new Set(categoryIds)
  const groupsTouched = new Set(categoryIds.map((id) => categories.find((c) => c.id === id)?.group_id).filter(Boolean))
  const hit = budgetStatuses(budgets, spending, categories, groups).find(
    (s) =>
      s.state !== 'ok' &&
      ((s.budget.category_id && touched.has(s.budget.category_id)) || (s.budget.group_id && groupsTouched.has(s.budget.group_id))),
  )
  if (!hit) return ''
  return hit.state === 'over' ? `${hit.name} is over budget` : `${hit.name} at ${Math.round(hit.share * 100)}% of budget`
}
