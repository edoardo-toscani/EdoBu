// Paybacks: money someone pays me back, linked to the payment(s) it covers
// (dad for a doctor's bill, my partner's half of a shared cost, a shop's refund).
// Linked, the payment counts only for what I really paid and the payback isn't income
// (see netAmount/expandSplits in splits.ts and 0014_paybacks.sql).
import { fetchRange, toTransaction } from './data'
import { toISODate } from './format'
import { supabase } from './supabase'
import { shopKey } from './subscriptions'
import type { Category, Transaction } from './types'

export type PaybackLink = { expense: Transaction; amount: number }

/** One way a payback could be matched: the payments, how much of each, and why. */
export type Suggestion = { links: PaybackLink[]; reason: string; score: number; kind: 'same' | 'half' | 'most' | 'several' }

const LOOK_BACK_DAYS = 75 // a payback covers payments from up to this long before it
const LOOK_AHEAD_DAYS = 2 // (or paid just before the bank books the payment)

/** Saves the links of one payback, replacing its old ones (empty list = unlink). */
export async function savePaybackLinks(refundId: string, links: { expenseId: string; amount: number }[]): Promise<string> {
  const { error } = await supabase.rpc('set_paybacks', {
    p_refund_id: refundId,
    p_links: links.map((l) => ({ expense_id: l.expenseId, amount: Math.round(l.amount * 100) / 100 })),
  })
  return error ? `Couldn’t link it: ${error.message}` : ''
}

/** What one transaction is linked to: for a payback, the payments; for a payment, the paybacks. */
export async function fetchLinks(t: Transaction): Promise<{ other: Transaction; amount: number }[]> {
  const mine = t.direction === 'in' ? 'refund_id' : 'expense_id'
  const theirs = t.direction === 'in' ? 'expense_id' : 'refund_id'
  const { data, error } = await supabase.from('paybacks').select(`amount, ${theirs}`).eq(mine, t.id)
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as unknown as Record<string, unknown>[]
  if (rows.length === 0) return []
  const ids = rows.map((r) => r[theirs] as string)
  const { data: others, error: e2 } = await supabase
    .from('transactions')
    .select(
      'id, date, amount, direction, description, merchant, category_id, note, source, transaction_splits(id, category_id, amount, note), paid_back:paybacks!paybacks_expense_fk(amount), paying_back:paybacks!paybacks_refund_fk(amount)',
    )
    .in('id', ids)
  if (e2) throw new Error(e2.message)
  const byId = new Map(((others ?? []) as unknown as Record<string, unknown>[]).map((o) => [o.id as string, toTransaction(o)]))
  return rows.flatMap((r) => {
    const other = byId.get(r[theirs] as string)
    return other ? [{ other, amount: Number(r.amount) }] : []
  })
}

/** Payments a payback dated `date` could cover: money out around it, not already fully paid back. */
export async function fetchCandidates(date: string): Promise<Transaction[]> {
  const day = new Date(`${date}T00:00:00`)
  const from = new Date(day.getTime() - LOOK_BACK_DAYS * 86_400_000)
  const until = new Date(day.getTime() + (LOOK_AHEAD_DAYS + 1) * 86_400_000)
  const rows = await fetchRange(toISODate(from), toISODate(until))
  return rows.filter((t) => t.direction === 'out' && t.amount - t.paid_back > 0.004)
}

const cents = (n: number) => Math.round(n * 100)
const left = (t: Transaction) => (cents(t.amount) - cents(t.paid_back)) / 100
const daysApart = (a: string, b: string) => Math.abs(new Date(`${a}T12:00:00Z`).getTime() - new Date(`${b}T12:00:00Z`).getTime()) / 86_400_000

/**
 * Likely matches for a payback, best first:
 *  - one payment of exactly the same amount, or exactly twice it ("your half")
 *  - one payment a little more than it (dad paying back €130 of €132: up to 5% more)
 *  - two or three payments that add up exactly to it, if they belong together
 *    (same spending group, within two weeks of each other), so numbers that
 *    happen to add up don't get suggested
 * Payments from the same shop (a shop refund), in the category the payback names
 * ("Shared with partner (received)" -> "Shared with partner") or close in time rank higher.
 */
export function suggestPaybacks(refund: Transaction, candidates: Transaction[], categories: Category[]): Suggestion[] {
  const target = cents(refund.amount - refund.paying_back)
  if (target <= 0) return []
  const byId = new Map(categories.map((c) => [c.id, c]))
  const refundCategory = refund.category_id ? byId.get(refund.category_id) : undefined
  const pairedName = refundCategory?.name.replace(/\s*\((received|paid back)\)\s*$/i, '').toLowerCase()
  const refundShop = refund.merchant ? shopKey(refund.merchant) : ''

  // The 30 closest payments are plenty (and keep the combinations quick)
  const pool = candidates
    .filter((c) => c.id !== refund.id && c.date <= toISODate(new Date(new Date(`${refund.date}T00:00:00`).getTime() + LOOK_AHEAD_DAYS * 86_400_000)))
    .sort((a, b) => daysApart(a.date, refund.date) - daysApart(b.date, refund.date))
    .slice(0, 30)

  const bonus = (t: Transaction) => {
    let points = 0
    const category = t.category_id ? byId.get(t.category_id) : undefined
    if (refundShop && t.merchant && shopKey(t.merchant) === refundShop) points += 3 // a shop's own refund
    if (pairedName && category && category.name.toLowerCase() === pairedName) points += 3 // "X (received)" pays back "X"
    points += Math.max(0, 2 - daysApart(t.date, refund.date) / 15) // recent payments first
    return points
  }
  const label = (t: Transaction) => t.note || t.merchant || 'Payment'
  const money = (c: number) => `€${(c / 100).toFixed(2).replace('.', ',')}`
  const found: Suggestion[] = []

  for (const t of pool) {
    const rest = cents(left(t))
    if (rest === target) found.push({ links: [{ expense: t, amount: target / 100 }], reason: `${label(t)}, same amount`, score: 10 + bonus(t), kind: 'same' })
    else if (rest === target * 2) found.push({ links: [{ expense: t, amount: target / 100 }], reason: `Half of ${label(t)} (${money(rest)})`, score: 8 + bonus(t), kind: 'half' })
    else if (rest > target && rest - target <= target * 0.05) {
      // Close: the payback covers most of the payment (the rest I paid myself)
      found.push({ links: [{ expense: t, amount: target / 100 }], reason: `Most of ${label(t)} (${money(rest)})`, score: 5 + bonus(t), kind: 'most' })
    }
  }
  // Several payments only when they belong together
  const groupOf = (t: Transaction) => (t.category_id ? (byId.get(t.category_id)?.group_id ?? t.category_id) : 'none')
  const together = (list: Transaction[]) => {
    const dates = list.map((t) => new Date(`${t.date}T12:00:00Z`).getTime())
    return new Set(list.map(groupOf)).size === 1 && !list.some((t) => !t.category_id) && (Math.max(...dates) - Math.min(...dates)) / 86_400_000 <= 14
  }
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i]
      const b = pool[j]
      const ab = cents(left(a)) + cents(left(b))
      if (ab === target && together([a, b])) {
        found.push({
          links: [{ expense: a, amount: left(a) }, { expense: b, amount: left(b) }],
          reason: `${label(a)} + ${label(b)}`,
          score: 6 + (bonus(a) + bonus(b)) / 2,
          kind: 'several',
        })
      }
      if (ab >= target) continue
      for (let k = j + 1; k < Math.min(pool.length, 18); k++) {
        const c = pool[k]
        if (ab + cents(left(c)) === target && together([a, b, c])) {
          found.push({
            links: [{ expense: a, amount: left(a) }, { expense: b, amount: left(b) }, { expense: c, amount: left(c) }],
            reason: `${label(a)} + ${label(b)} + ${label(c)}`,
            score: 4 + (bonus(a) + bonus(b) + bonus(c)) / 3,
            kind: 'several',
          })
        }
      }
    }
  }
  return found.sort((x, y) => y.score - x.score).slice(0, 3)
}

/**
 * Past money in that's probably a payback not linked yet: anything in a "paid back
 * to me" category, or a transfer that exactly matches recent payments.
 */
export function unlinkedPaybacks(incoming: Transaction[], candidates: Transaction[], categories: Category[], dismissed: string[]) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  return incoming
    .filter((t) => t.direction === 'in' && cents(t.amount - t.paying_back) > 0 && !dismissed.includes(`payback|${t.id}`))
    .flatMap((t) => {
      const type = t.category_id ? byId.get(t.category_id)?.type : undefined
      if (type === 'transfer' || type === 'held') return []
      const all = suggestPaybacks(t, candidates, categories)
      // Money in a "paid back" category always asks. Other money in (e.g. family support)
      // only when one payment matches it exactly or is exactly double ("your half")
      if (type === 'reimbursement') return [{ refund: t, suggestions: all }]
      const strong = all.filter((s) => s.kind === 'same' || s.kind === 'half')
      return strong.length ? [{ refund: t, suggestions: strong }] : []
    })
}
