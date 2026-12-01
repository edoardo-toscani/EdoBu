// Categories: the starting list from PROJECT_BRIEF.md, loading/saving them, and helpers.
import { seedStartingGroups } from './groups'
import { seedStartingRules } from './rules'
import { supabase } from './supabase'
import type { Category, CategoryType, Direction, Group } from './types'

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
  { name: 'Gifts', type: 'expense' },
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
 * starting list, giving out the 8 chart colours from DESIGN.md in order,
 * and the starting groups and rules that point at them.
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
  const created = await fetchCategories()
  await seedStartingGroups(created)
  await seedStartingRules(created)
  return fetchCategories() // again, now with their groups
}

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase.from('categories').select('id, name, type, color, icon, group_id')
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

// --- Creating, editing, deleting -------------------------------------------

export type CategoryFields = { name: string; type: CategoryType; icon: string; group_id: string | null }

/** Turns database errors into plain sentences. */
function explain(error: { code?: string; message: string }, fields: CategoryFields): string {
  if (error.code === '23505') {
    return `You already have a ${TYPE_LABELS[fields.type].toLowerCase()} category called "${fields.name}". Pick another name.`
  }
  return `${error.message}. Check your connection and try again.`
}

/** Saves a new category (id null) or changes to an existing one. Returns an error sentence, or '' if it worked. */
export async function saveCategory(id: string | null, fields: CategoryFields): Promise<string> {
  const { error } = id
    ? await supabase.from('categories').update(fields).eq('id', id)
    : await supabase.from('categories').insert(fields)
  return error ? explain(error, fields) : ''
}

export async function deleteCategory(id: string): Promise<string> {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** How many transactions and rules use a category (shown before deleting it). */
export async function countUsage(id: string): Promise<{ transactions: number; rules: number }> {
  const [t, r] = await Promise.all([
    supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('category_id', id),
    supabase.from('rules').select('id', { count: 'exact', head: true }).eq('category_id', id),
  ])
  return { transactions: t.count ?? 0, rules: r.count ?? 0 }
}

// --- Helpers ----------------------------------------------------------------

export const COLOUR_SLOTS = ['1', '2', '3', '4', '5', '6', '7', '8']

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

/** One line explaining each type, shown when creating or editing a category. */
export const TYPE_HINTS: Record<CategoryType, string> = {
  expense: 'Money I spend.',
  income: 'Money I earn or receive.',
  reimbursement: 'Money paid back to me, like my girlfriend’s half of a shared cost.',
  transfer: 'Moving money between my own accounts. Not counted as spending.',
  held: 'Money I collect or pass on for others. Not counted as income or spending.',
}

// --- Colours: a category shows its group's hue (DESIGN.md "Colour follows the group") ---

/** Group id -> colour slot, kept up to date by the app whenever groups load. */
let groupSlot = new Map<string, string>()

export function setColourGroups(groups: Group[]): void {
  groupSlot = new Map(groups.filter((g) => g.color).map((g) => [g.id, g.color!]))
}

/**
 * CSS colour for a category: its group's hue; for categories without a group,
 * green for money coming in and grey for everything else.
 */
export function categoryColour(category: Category | undefined): string {
  if (!category) return 'var(--color-cat-none)' // not sorted yet
  const slot = category.group_id ? groupSlot.get(category.group_id) : undefined
  if (slot) return `var(--color-cat-${slot})`
  if (category.type === 'income' || category.type === 'reimbursement') return 'var(--color-positive)'
  return 'var(--color-muted)'
}
