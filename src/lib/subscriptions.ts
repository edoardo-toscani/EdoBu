// Subscriptions: spotting payments that repeat about every month at a steady amount
// (Anthropic, Iliad, Swapfiets…), so Plan can show what they cost and when they're due.
// Worked out from history, so nothing has to be set up by hand.
import { useEffect, useState } from 'react'
import { normalizeText } from './autoSort'
import { formatMoney } from './format'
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
  previousAmount?: number // set when the latest payment's price differs from before
  changedOn?: string // the date of that first payment at the new price
  isNew?: boolean // started recently (nothing to this shop before), so worth pointing out
}

const MIN_PAYMENTS = 3 // at least three months in a row before calling it a subscription
const MONTHLY = { min: 25, max: 36 } // days between payments that count as "monthly"
const STEADY = 0.15 // each payment within ±15% of the next one (one bigger price change allowed)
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

function isMonthlyGap(newer: Transaction, older: Transaction): boolean {
  const gap = (toDate(newer.date).getTime() - toDate(older.date).getTime()) / day
  return gap >= MONTHLY.min && gap <= MONTHLY.max
}

/**
 * The newest stretch of payments about a month apart, each close to the one after
 * it. One clear price change is allowed (a subscription getting more expensive is
 * still the same subscription); `step` is where the older price starts.
 */
function steadyRun(payments: Transaction[]): { run: Transaction[]; step: number | null } {
  if (payments.length === 0) return { run: [], step: null }
  const run: Transaction[] = [payments[0]]
  let step: number | null = null
  for (const p of payments.slice(1)) {
    const newer = run.at(-1)!
    if (!isMonthlyGap(newer, p)) break // not monthly: the run ends
    if (Math.abs(p.amount - newer.amount) > newer.amount * STEADY) {
      if (step !== null) break // a second big change: not a steady subscription
      step = run.length
    }
    run.push(p)
  }
  // A "change" right at the end (only one payment at the old price) isn't one yet
  if (step !== null && run.length - step < 2) return { run: run.slice(0, step), step: null }
  return { run, step }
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
    // A payment I added by hand has no shop name; its note ("Iliad") stands in
    const name = t.merchant ?? t.note
    if (t.direction !== 'out' || !name) continue
    const key = shopKey(name)
    if (key.length < 3 || hiddenShops.has(key)) continue
    byShop.set(key, [...(byShop.get(key) ?? []), t])
  }

  const earliest = transactions.reduce((min, t) => (t.date < min ? t.date : min), '9999-12-31')
  const found: Subscription[] = []
  for (const [key, list] of byShop) {
    const payments = [...list].sort((a, b) => b.date.localeCompare(a.date)) // newest first
    // Look at the latest run of steady, monthly payments
    const { run, step } = steadyRun(payments)
    if (run.length < MIN_PAYMENTS) continue
    let previousAmount: number | undefined
    let changedOn: string | undefined
    if (step !== null) {
      // A clear price change: run[step] is the last payment at the old price
      previousAmount = median(run.slice(step).map((p) => p.amount))
      changedOn = run[step - 1].date
    } else {
      // A smaller change on the latest payment (within the ±15% that still counts as steady)
      const before = median(run.slice(1).map((p) => p.amount))
      if (Math.abs(run[0].amount - before) >= Math.max(0.5, before * 0.05)) {
        previousAmount = before
        changedOn = run[0].date
      }
    }

    const last = run[0].date
    if ((today.getTime() - toDate(last).getTime()) / day > STILL_ACTIVE_DAYS) continue // stopped

    const gaps = run.slice(0, -1).map((p, i) => (toDate(p.date).getTime() - toDate(run[i + 1].date).getTime()) / day)
    const next = new Date(toDate(last).getTime() + Math.round(median(gaps)) * day)
    const since = run.at(-1)!.date
    found.push({
      key,
      name: (run.find((p) => p.merchant) ?? run[0]).merchant ?? run[0].note!,
      amount: previousAmount !== undefined ? run[0].amount : median(run.map((p) => p.amount)),
      payments: run,
      last,
      next: isoOf(next),
      categoryId: run[0].category_id,
      since,
      ...(previousAmount !== undefined ? { previousAmount, changedOn } : {}),
      // New: no earlier payments to this shop, though the history goes back further
      isNew: payments.length === run.length && (toDate(since).getTime() - toDate(earliest).getTime()) / day > 35,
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

// --- Alerts: a subscription changed price, or a new one started ---

export type SubscriptionAlert = {
  id: string // remembered when dismissed, e.g. "price|iliad|2026-12-02"
  kind: 'price-up' | 'price-down' | 'new'
  sub: Subscription
  title: string
  body: string
}

const ALERT_DAYS = 45 // only recent changes are news

/** Recent price changes and new subscriptions, minus the ones I've dismissed. */
export function subscriptionAlerts(subs: Subscription[], dismissed: string[], today = new Date()): SubscriptionAlert[] {
  const recent = (iso: string) => (today.getTime() - toDate(iso).getTime()) / day <= ALERT_DAYS
  const money = (n: number) => formatMoney(n)
  const alerts: SubscriptionAlert[] = []
  for (const sub of subs) {
    if (sub.previousAmount !== undefined && sub.changedOn && recent(sub.changedOn)) {
      const up = sub.amount > sub.previousAmount
      const diff = Math.abs(sub.amount - sub.previousAmount)
      alerts.push({
        id: `price|${sub.key}|${sub.changedOn}`,
        kind: up ? 'price-up' : 'price-down',
        sub,
        title: `${sub.name} ${up ? 'went up' : 'got cheaper'}`,
        body: `${money(sub.previousAmount)} → ${money(sub.amount)} a month (${up ? '+' : '−'}${money(diff)}, ${up ? '+' : '−'}${money(diff * 12)} a year).`,
      })
    }
    if (sub.isNew && (today.getTime() - toDate(sub.since).getTime()) / day <= 100) {
      alerts.push({
        id: `new|${sub.key}|${sub.since}`,
        kind: 'new',
        sub,
        title: `New subscription: ${sub.name}`,
        body: `${money(sub.amount)} a month since ${toDate(sub.since).toLocaleDateString('en-GB', { month: 'long' })}, ${money(sub.amount * 12)} a year.`,
      })
    }
  }
  return alerts.filter((a) => !dismissed.includes(a.id))
}

export async function fetchDismissedAlerts(): Promise<string[]> {
  const { data, error } = await supabase.from('user_settings').select('dismissed_alerts').maybeSingle()
  if (error) throw new Error(error.message)
  return (data?.dismissed_alerts as string[] | undefined) ?? []
}

/** "Got it": the alert doesn't come back (on any device). */
export async function dismissAlert(id: string, already: string[]): Promise<string> {
  const { error } = await supabase
    .from('user_settings')
    .upsert({ dismissed_alerts: [...new Set([...already, id])].slice(-200), updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** Dismissed alerts, reloaded when `version` goes up (null while loading). */
export function useDismissedAlerts(version: number): string[] | null {
  const [dismissed, setDismissed] = useState<string[] | null>(null)
  useEffect(() => {
    fetchDismissedAlerts()
      .then(setDismissed)
      .catch(() => setDismissed([]))
  }, [version])
  return dismissed
}
