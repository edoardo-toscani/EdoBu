// Rules: "if the description contains X -> category Y".
// Used by the N26 import (milestone 5) to sort transactions automatically.
import { supabase } from './supabase'
import type { Category, Rule } from './types'

/** Starting rules from PROJECT_BRIEF.md: match text -> category name. */
export const STARTING_RULES: { match: string; category: string }[] = [
  { match: 'UBER *EATS', category: 'Food delivery' },
  { match: 'Glovo', category: 'Food delivery' },
  { match: 'Supermarkt Verboom', category: 'Groceries' },
  { match: 'Albert Heijn', category: 'Groceries' },
  { match: 'COOP', category: 'Groceries' },
  { match: 'GOOGLE*GOOGLE PLAY', category: 'Gaming' },
  { match: 'STEAMGAMES', category: 'Gaming' },
  { match: 'Driffle', category: 'Gaming' },
  { match: 'ILIAD', category: 'Subscriptions' },
  { match: 'OPENAI', category: 'Subscriptions' },
  { match: 'ANTHROPIC', category: 'Subscriptions' },
  { match: 'Swapfiets', category: 'Subscriptions' },
  { match: 'NLOV', category: 'Transport' }, // Dutch public transport (OV) card payments
  { match: 'CLESS TICKET ATM MILAN', category: 'Transport' },
  { match: 'TRENORD', category: 'Transport' },
  { match: 'TRENITALIA', category: 'Transport' },
  { match: 'FLIX', category: 'Transport' },
]

/** Called once, right after the starting categories are created. */
export async function seedStartingRules(categories: Category[]): Promise<void> {
  const expenseId = new Map(categories.filter((c) => c.type === 'expense').map((c) => [c.name, c.id]))
  const rows = STARTING_RULES.flatMap((r) => {
    const category_id = expenseId.get(r.category)
    return category_id ? [{ match_text: r.match, category_id }] : []
  })
  const { error } = await supabase.from('rules').insert(rows)
  if (error) throw new Error(error.message)
}

export async function loadRules(): Promise<Rule[]> {
  const { data, error } = await supabase.from('rules').select('id, match_text, category_id, priority')
  if (error) throw new Error(error.message)
  return data as Rule[]
}

export type RuleFields = { match_text: string; category_id: string }

/** Saves a new rule (id null) or changes to one. Returns an error sentence, or '' if it worked. */
export async function saveRule(id: string | null, fields: RuleFields): Promise<string> {
  const { error } = id
    ? await supabase.from('rules').update(fields).eq('id', id)
    : await supabase.from('rules').insert(fields)
  return error ? `Couldn't save the rule: ${error.message}. Check your connection and try again.` : ''
}

export async function deleteRule(id: string): Promise<string> {
  const { error } = await supabase.from('rules').delete().eq('id', id)
  return error ? `Couldn't delete the rule: ${error.message}. Check your connection and try again.` : ''
}

/**
 * Which category a bank description belongs to, or null if no rule matches.
 * Matching ignores upper/lower case. If several rules match, the longest
 * (most specific) match text wins: "UBER *EATS" beats "UBER".
 */
export function matchRule(description: string, rules: Rule[]): string | null {
  const text = description.toLowerCase()
  let best: Rule | null = null
  for (const rule of rules) {
    if (!text.includes(rule.match_text.toLowerCase())) continue
    if (!best || rule.match_text.length > best.match_text.length) best = rule
  }
  return best?.category_id ?? null
}
