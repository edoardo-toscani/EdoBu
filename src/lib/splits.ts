// Split transactions: saving the parts, and treating parts like small transactions.
import { parseAmount } from './format'
import { supabase } from './supabase'
import type { Transaction } from './types'

export type SplitPart = { amount: number; category_id: string | null; note: string | null }

/**
 * Replaces a transaction's parts in one go (an empty list removes the split).
 * The database refuses if the parts don't add up to the transaction's amount.
 * Returns an error sentence, or '' if it worked.
 */
export async function saveSplits(transactionId: string, parts: SplitPart[]): Promise<string> {
  const { error } = await supabase.rpc('set_transaction_splits', {
    p_transaction_id: transactionId,
    p_splits: parts,
  })
  return error ? `Couldn't save the split: ${error.message}` : ''
}

/**
 * What a transaction really counts for: a payment minus what was paid back of it;
 * money in minus the part that is a payback (that part isn't income).
 */
export function netAmount(t: Transaction): number {
  const covered = t.direction === 'out' ? (t.paid_back ?? 0) : (t.paying_back ?? 0)
  return Math.max(0, Math.round((t.amount - covered) * 100) / 100)
}

/**
 * For adding things up (every total, chart and insight goes through here):
 *  - paybacks count: a payment counts only for what I really paid, and a payback
 *    isn't money in; fully paid back (or fully a payback) means it doesn't count at all
 *  - a split transaction becomes one entry per part (same date and direction, the
 *    part's share and category). Others stay as they are.
 */
export function expandSplits(rows: Transaction[]): Transaction[] {
  return rows.flatMap((t) => {
    const net = netAmount(t)
    if (net === 0) return []
    const share = net / t.amount // 1 when nothing was paid back
    const cents = (amount: number) => Math.round(amount * share * 100) / 100
    return t.splits.length === 0
      ? [share === 1 ? t : { ...t, amount: net }]
      : t.splits.map((s) => ({
          ...t,
          id: `${t.id}:${s.id}`, // "transaction id:part id"; originalId() gets the transaction back
          amount: cents(s.amount),
          category_id: s.category_id,
          note: s.note ?? t.note, // a part's own note, e.g. "Gift for a friend"
          splits: [],
        }))
  })
}

/** The transaction an entry comes from (split parts have ids like "transaction:part"). */
export function originalId(id: string): string {
  return id.split(':')[0]
}

/** Category ids a transaction counts under: its own, or its parts'. null = unsorted. */
export function categoryIdsOf(t: Transaction): (string | null)[] {
  return t.splits.length ? t.splits.map((s) => s.category_id) : [t.category_id]
}

/** A part being edited in the split editor (amount still as typed text). */
export type PartDraft = { key: number; amountText: string; categoryId: string | null; note: string }

/** Cents still to assign (negative = too much), or null if a part has an invalid amount. */
export function remainingCents(parts: PartDraft[], total: number | null): number | null {
  if (total === null) return null
  let sum = 0
  for (const p of parts) {
    const amount = parseAmount(p.amountText)
    if (amount === null) return null
    sum += Math.round(amount * 100)
  }
  return Math.round(total * 100) - sum
}
