// Automatic sorting for imported transactions. For each one, try in order:
//   1. a "Category" column in the file (my own labels)
//   2. my rules ("description contains X")
//   3. memory: the category I gave this same shop/person last time
//   4. otherwise Uncategorized
// A category is only used if it fits the direction (no "Groceries" on money coming in).
import { categoriesFor } from './categories'
import type { ImportRow } from './n26'
import { matchRule } from './rules'
import { supabase } from './supabase'
import type { Category, Direction, Rule } from './types'

export type SortReason = 'file' | 'rule' | 'memory' | 'none'

/** Lower case, letters only: "GLOVO*Order 123" -> "glovo order". Shared with quick-add suggestions. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-zà-ÿ]+/g, ' ')
    .trim()
}

/** Memory key: direction + shop name without numbers or punctuation, e.g. "out|uber eats pending". */
function memoryKey(direction: Direction, merchant: string): string {
  return `${direction}|${normalizeText(merchant)}`
}

export type Memory = Map<string, string> // memory key -> category id

/** Builds the memory from my categorised transactions (the most recent choice wins). */
export async function loadMemory(): Promise<Memory> {
  const { data, error } = await supabase
    .from('transactions')
    .select('merchant, direction, category_id, date')
    .not('merchant', 'is', null)
    .not('category_id', 'is', null)
    .order('date', { ascending: false })
  if (error) throw new Error(error.message)
  return rememberRows(data as { merchant: string; direction: Direction; category_id: string }[])
}

/** Adds rows to a memory; rows earlier in the list win. */
export function rememberRows(
  rows: { merchant: string; direction: Direction; category_id: string | null }[],
  memory: Memory = new Map(),
): Memory {
  for (const r of rows) {
    if (!r.category_id || !r.merchant) continue
    const key = memoryKey(r.direction, r.merchant)
    if (key.endsWith('|')) continue // no letters at all, nothing to remember
    if (!memory.has(key)) memory.set(key, r.category_id)
  }
  return memory
}

export function sortRow(
  row: ImportRow,
  categories: Category[],
  rules: Rule[],
  memory: Memory,
): { categoryId: string | null; reason: SortReason } {
  const allowed = categoriesFor(row.direction, categories)
  const fits = (id: string | null) => (id && allowed.some((c) => c.id === id) ? id : null)

  if (row.fileCategory) {
    const named = allowed.find((c) => c.name.toLowerCase() === row.fileCategory.toLowerCase())
    if (named) return { categoryId: named.id, reason: 'file' }
  }
  const byRule = fits(matchRule(row.description, rules))
  if (byRule) return { categoryId: byRule, reason: 'rule' }
  const byMemory = fits(memory.get(memoryKey(row.direction, row.merchant)) ?? null)
  if (byMemory) return { categoryId: byMemory, reason: 'memory' }
  return { categoryId: null, reason: 'none' }
}

/**
 * Sorts a whole import. Rows I labelled in the file also teach the memory,
 * so a November Glovo order gets sorted from my labelled October ones.
 */
export function sortAll(rows: ImportRow[], categories: Category[], rules: Rule[], memory: Memory) {
  const fromFile = rows
    .map((row) => ({ row, sorted: sortRow(row, categories, rules, new Map()) }))
    .filter(({ sorted }) => sorted.reason === 'file')
    .sort((a, b) => b.row.date.localeCompare(a.row.date))
    .map(({ row, sorted }) => ({ merchant: row.merchant, direction: row.direction, category_id: sorted.categoryId }))
  const combined = rememberRows(fromFile, new Map(memory)) // saved choices first, then the file's
  return rows.map((row) => sortRow(row, categories, rules, combined))
}
