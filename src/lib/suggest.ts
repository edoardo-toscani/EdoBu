// Quick add helpers: which categories I use most (shown first), and a category
// suggestion from what I type in the note, based on my rules and my history.
import { normalizeText } from './autoSort'
import { matchRule } from './rules'
import { supabase } from './supabase'
import type { Direction, Rule } from './types'

export type QuickAddHints = {
  usage: Map<string, number> // category id -> times used in the last year
  memory: Map<string, string> // "direction|text" (note or shop) -> category id, most recent choice
}

/** Reads the last year of categorised transactions once, when the add panel opens. */
export async function loadQuickAddHints(): Promise<QuickAddHints> {
  const since = new Date()
  since.setFullYear(since.getFullYear() - 1)
  const { data, error } = await supabase
    .from('transactions')
    .select('note, merchant, category_id, direction')
    .not('category_id', 'is', null)
    .gte('date', since.toISOString().slice(0, 10))
    .order('date', { ascending: false })
    .limit(3000)
  if (error) throw new Error(error.message)

  const usage = new Map<string, number>()
  const memory = new Map<string, string>()
  for (const row of data as { note: string | null; merchant: string | null; category_id: string; direction: Direction }[]) {
    usage.set(row.category_id, (usage.get(row.category_id) ?? 0) + 1)
    for (const text of [row.note, row.merchant]) {
      const key = text ? normalizeText(text) : ''
      // Newest first, so the first time a text is seen is the most recent choice
      if (key.length >= 3 && !memory.has(`${row.direction}|${key}`)) memory.set(`${row.direction}|${key}`, row.category_id)
    }
  }
  return { usage, memory }
}

/**
 * A category for what I've typed so far, or null. Tries my rules first, then my
 * history: the longest known text contained in what I typed ("esselunga milano"
 * contains "esselunga"), or one that starts with it while I'm still typing ("essel").
 */
export function suggestCategory(text: string, direction: Direction, hints: QuickAddHints, rules: Rule[]): string | null {
  const typed = normalizeText(text)
  if (typed.length < 3) return null

  const byRule = matchRule(text, rules)
  if (byRule) return byRule

  let best: { length: number; categoryId: string } | null = null
  for (const [key, categoryId] of hints.memory) {
    const [keyDirection, known] = key.split('|')
    if (keyDirection !== direction) continue
    const matches = typed.includes(known) || (typed.length >= 4 && known.startsWith(typed))
    if (matches && (!best || known.length > best.length)) best = { length: known.length, categoryId }
  }
  return best?.categoryId ?? null
}
