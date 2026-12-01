// Subscriptions: spotting payments that repeat about every month at a steady amount
// (Anthropic, Iliad, Swapfiets…), so Plan can show what they cost and when they're due.
// Worked out from history, so nothing has to be set up by hand.
import { useEffect, useState } from 'react'
import { normalizeText } from './autoSort'
import { supabase } from './supabase'
import type { Transaction } from './types'

export type Subscription = {
  key: string // the shop's main name, cleaned (also what "Not a subscription" remembers), see shopKey
  name: string // shop name as the bank shows it
  amount: number // typical monthly price (the median of the payments)
  payments: Transaction[] // newest first
  last: string // "YYYY-MM-DD" of the latest payment
  next: string // when the next one is expected
  categoryId: string | null
  since: string // first payment seen
}

const MIN_PAYMENTS = 3 // at least three months in a row before calling it a subscription
const MONTHLY = { min: 25, max: 36 } // days between payments that count as "monthly"
const STEADY = 0.15 // each payment within ±15% of the usual price
const STILL_ACTIVE_DAYS = 45 // stopped if nothing came for longer than this

const day = 86_400_000

/**
 * The shop's main name: the first word, cleaned. The CSV export and the bank sync
 * name the same shop differently ("ILIAD ITALIA" vs "Iliad"), so both count as "iliad".
 */
export function shopKey(merchant: string): string {
  return normalizeText(merchant).split(' ')[0] ?? ''
}
const toDate = (iso: string) => new Date(`${iso}T00:00:00`)
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * Finds subscriptions in a list of transactions (best: the last 12+ months).
 * A shop counts when its recent payments come roughly once a month, at a steady
 * amount, and the latest one isn't too long ago.
 */
export function detectSubscriptions(transactions: Transaction[], hidden: string[] = [], today = new Date()): Subscription[] {
  const byShop = new Map<string, Transaction[]>()
  const hiddenShops = new Set(hidden.map(shopKey))
  for (const t of transactions) {
    if (t.direction !== 'out' || !t.merchant) continue
    const key = shopKey(t.merchant)
    if (key.length < 3 || hiddenShops.has(key)) continue
    byShop.set(key, [...(byShop.get(key) ?? []), t])
  }

  const found: Subscription[] = []
  for (const [key, list] of byShop) {
    const payments = [...list].sort((a, b) => b.date.localeCompare(a.date)) // newest first
    // Look at the latest run of steady, monthly payments
    const usual = median(payments.slice(0, 6).map((p) => p.amount))
    const run: Transaction[] = []
    for (const p of payments) {
      if (Math.abs(p.amount - usual) > usual * STEADY) break // price changed: the run ends
      const previous = run.at(-1)
      if (previous) {
        const gap = (toDate(previous.date).getTime() - toDate(p.date).getTime()) / day
        if (gap < MONTHLY.min || gap > MONTHLY.max) break // not monthly: the run ends
      }
      run.push(p)
    }
    if (run.length < MIN_PAYMENTS) continue

    const last = run[0].date
    if ((today.getTime() - toDate(last).getTime()) / day > STILL_ACTIVE_DAYS) continue // stopped

    const gaps = run.slice(0, -1).map((p, i) => (toDate(p.date).getTime() - toDate(run[i + 1].date).getTime()) / day)
    const next = new Date(toDate(last).getTime() + Math.round(median(gaps)) * day)
    found.push({
      key,
      name: run[0].merchant!,
      amount: median(run.map((p) => p.amount)),
      payments: run,
      last,
      next: isoOf(next),
      categoryId: run[0].category_id,
      since: run.at(-1)!.date,
    })
  }
  return found.sort((a, b) => a.next.localeCompare(b.next)) // next due first
}

// --- "Not a subscription": remembered in my settings, so it works on every device ---

export async function fetchHiddenSubscriptions(): Promise<string[]> {
  const { data, error } = await supabase.from('user_settings').select('hidden_subscriptions').maybeSingle()
  if (error) throw new Error(error.message)
  return (data?.hidden_subscriptions as string[] | undefined) ?? []
}

export async function hideSubscription(key: string, alreadyHidden: string[]): Promise<string> {
  const { error } = await supabase
    .from('user_settings')
    .upsert({ hidden_subscriptions: [...new Set([...alreadyHidden, key])], updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** Undo "Not a subscription": it shows up again (if it's still being paid). */
export async function unhideSubscription(key: string, alreadyHidden: string[]): Promise<string> {
  const { error } = await supabase
    .from('user_settings')
    .upsert({ hidden_subscriptions: alreadyHidden.filter((k) => k !== key), updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** Shops I said aren't subscriptions, reloaded when `version` goes up (null while loading). */
export function useHiddenSubscriptions(version: number): string[] | null {
  const [hidden, setHidden] = useState<string[] | null>(null)
  useEffect(() => {
    fetchHiddenSubscriptions()
      .then(setHidden)
      .catch(() => setHidden([])) // not critical: show everything
  }, [version])
  return hidden
}
