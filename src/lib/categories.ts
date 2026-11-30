// Categories: the starting list from PROJECT_BRIEF.md, loading them, and helpers.
import { supabase } from './supabase'
import type { Category, CategoryType, Direction } from './types'

const STARTING_CATEGORIES: { name: string; type: CategoryType }[] = [
  // Expense
  { name: 'Food delivery', type: 'expense' },
  { name: 'Groceries', type: 'expense' },
  { name: 'Eating out', type: 'expense' },
  { name: 'Going out & fun', type: 'expense' },
  { name: 'Gaming', type: 'expense' },
  { name: 'Subscriptions', type: 'expense' },
  { name: 'Transport', type: 'expense' },
  { name: 'Travel', type: 'expense' },
  { name: 'Sport', type: 'expense' },
  { name: 'Shopping', type: 'expense' },
  { name: 'Health', type: 'expense' },
  { name: 'Personal care', type: 'expense' },
  { name: 'Rent', type: 'expense' },
  { name: 'Shared with girlfriend', type: 'expense' },
  { name: 'Friends (paid back)', type: 'expense' },
  { name: 'Other', type: 'expense' },
  // Income
  { name: 'Family support', type: 'income' },
  { name: 'Sales', type: 'income' },
  { name: 'Other income', type: 'income' },
  // Reimbursement (money paid back to me)
  { name: 'Shared with girlfriend (received)', type: 'reimbursement' },
  { name: 'Refunds', type: 'reimbursement' },
  // Savings / transfer between my own accounts (not spending)
  { name: 'Savings', type: 'transfer' },
  // Held for others (not my money)
  { name: 'Fantasy league fees', type: 'held' },
]

/**
 * Loads my categories. The very first time (no categories yet) it creates the
 * starting list, giving out the 8 chart colours from DESIGN.md in order.
 */
export async function loadCategories(): Promise<Category[]> {
  const existing = await fetchCategories()
  if (existing.length > 0) return existing

  const rows = STARTING_CATEGORIES.map((c, i) => ({ ...c, color: String((i % 8) + 1) }))
  // ignoreDuplicates: if this runs twice at once, the second run adds nothing.
  const { error } = await supabase
    .from('categories')
    .upsert(rows, { onConflict: 'user_id,name,type', ignoreDuplicates: true })
  if (error) throw new Error(error.message)
  return fetchCategories()
}

async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase.from('categories').select('id, name, type, color, icon')
  if (error) throw new Error(error.message)
  return sortCategories(data as Category[])
}

/** Alphabetical, with the "Other…" catch-alls at the end. */
function sortCategories(list: Category[]): Category[] {
  return [...list].sort((a, b) => {
    const aOther = a.name.startsWith('Other')
    const bOther = b.name.startsWith('Other')
    if (aOther !== bOther) return aOther ? 1 : -1
    return a.name.localeCompare(b.name)
  })
}

/** Which category types make sense for money going out vs coming in. */
const TYPES_FOR_DIRECTION: Record<Direction, CategoryType[]> = {
  out: ['expense', 'transfer', 'held'],
  in: ['income', 'reimbursement', 'transfer', 'held'],
}

export function categoriesFor(direction: Direction, categories: Category[]): Category[] {
  return categories.filter((c) => TYPES_FOR_DIRECTION[direction].includes(c.type))
}

export const TYPE_LABELS: Record<CategoryType, string> = {
  expense: 'Expense',
  income: 'Income',
  reimbursement: 'Paid back to me',
  transfer: 'Savings and transfers',
  held: 'Held for others',
}

/** CSS colour for a category's dot (grey when there's no category). */
export function categoryColour(category: Category | undefined): string {
  return category?.color ? `var(--color-cat-${category.color})` : 'var(--color-cat-none)'
}
