// The automatic N26 sync, app side. The talking to the bank happens on Supabase's
// server (supabase/functions/bank), which holds the private key; this file only
// asks it for things, then sorts and saves the payments like a CSV import would.
//
//   connect:  startConnect() -> N26 approval -> back at edo-bu.vercel.app/?code=… -> finishConnect()
//   sync:     syncBank() pulls booked payments, skips ones I already have, sorts the
//             new ones (rules -> memory) and flags the unsure ones "to review".
import { useEffect, useRef } from 'react'
import { loadMemory, sortAll } from './autoSort'
import { toISODate } from './format'
import { findExisting } from './importer'
import { sha256, type ImportRow } from './n26'
import { loadRules } from './rules'
import { supabase } from './supabase'
import type { Category, Direction } from './types'

export type BankConnection = {
  id: string
  bank: string
  status: 'active' | 'expired'
  valid_until: string | null
  last_synced_at: string | null
  balance: number | null
  balance_at: string | null
  created_at: string
  last_error: string | null // why the last sync failed (cleared after a good one)
  last_error_at: string | null
}

/** What the server sends back for each payment (no account numbers). */
type BankTransaction = {
  ref: string | null
  date: string
  amount: number
  direction: Direction
  party: string
  reference: string
  kind: 'card' | 'transfer' | 'other'
}

export type SyncResult = { connected: boolean; expired?: boolean; added: number; toReview: number }

// The app syncs by itself when opened (or brought back), at most this often. Short on
// purpose: the scheduled checks also update "last synced", so a long wait here meant
// money that arrived after a check didn't show up when I opened the app. Syncs while I'm
// in the app don't count towards N26's 4 background reads a day.
const AUTO_SYNC_MINUTES = 15
const FIRST_SYNC_DAYS = 90 // how far back the first sync looks
const OVERLAP_DAYS = 5 // later syncs look back a bit, to catch late bookings
const SAME_PAYMENT_DAYS = 3 // a CSV row this close with the same amount is the same payment

/** Asks the server-side bank robot to do something. Throws an Error with a plain sentence. */
async function callBank<T>(action: string, extra: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke('bank', { body: { action, ...extra } })
  if (error) {
    let message = 'Couldn’t reach the bank service. Check your connection and try again.'
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (body?.error) message = body.error
    } catch {
      // no readable answer: keep the general sentence
    }
    throw new Error(message)
  }
  return data as T
}

/** My current N26 connection (active or expired), or null if I haven't connected. */
export async function fetchConnection(): Promise<BankConnection | null> {
  const { data, error } = await supabase
    .from('bank_connections')
    .select('id, bank, status, valid_until, last_synced_at, balance, balance_at, created_at, last_error, last_error_at')
    .in('status', ['active', 'expired'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) return null
  return { ...data, balance: data.balance === null ? null : Number(data.balance) } as BankConnection
}

/** Days until N26's permission ends (null if unknown). */
export function daysLeft(connection: BankConnection, now = new Date()): number | null {
  if (!connection.valid_until) return null
  return Math.max(0, Math.floor((new Date(connection.valid_until).getTime() - now.getTime()) / 86_400_000))
}

/** Sends me to N26 to approve read access (leaves the app). */
export async function startConnect(): Promise<void> {
  const { url } = await callBank<{ url: string }>('start')
  window.location.assign(url)
}

/** Back from N26: finish connecting. */
export async function finishConnect(code: string, state: string): Promise<void> {
  await callBank('finish', { code, state })
}

/** Ends the connection. `confirmed` is false if Enable Banking didn't confirm it ended there. */
export async function disconnectBank(): Promise<{ confirmed: boolean }> {
  const answer = await callBank<{ confirmed?: boolean }>('disconnect')
  return { confirmed: answer.confirmed !== false }
}

/** The last sync failed (and no good sync since): the reason, or null. */
export function syncProblem(connection: BankConnection): string | null {
  if (!connection.last_error || !connection.last_error_at) return null
  if (connection.last_synced_at && connection.last_synced_at > connection.last_error_at) return null
  return connection.last_error
}

/** Pulls new payments from N26 and saves them, sorted. */
export async function syncBank(categories: Category[]): Promise<SyncResult> {
  const connection = await fetchConnection()
  if (!connection || connection.status !== 'active') {
    return { connected: false, expired: connection?.status === 'expired', added: 0, toReview: 0 }
  }
  const from = new Date()
  if (connection.last_synced_at) {
    from.setTime(new Date(connection.last_synced_at).getTime())
    from.setDate(from.getDate() - OVERLAP_DAYS)
  } else {
    from.setDate(from.getDate() - FIRST_SYNC_DAYS)
  }
  const dateFrom = toISODate(from)

  const answer = await callBank<{ connected: boolean; expired?: boolean; transactions?: BankTransaction[] }>('fetch', {
    date_from: dateFrom,
  })
  if (!answer.connected) return { connected: false, expired: answer.expired, added: 0, toReview: 0 }

  const rows = await toRows(answer.transactions ?? [])
  const known = await findExisting(rows.map((r) => r.importHash))
  const fresh = await withoutRecorded(
    rows.filter((r) => !known.has(r.importHash)),
    dateFrom,
  )
  if (fresh.length === 0) return { connected: true, added: 0, toReview: 0 }

  const [rules, memory] = await Promise.all([loadRules(), loadMemory()])
  const sorted = sortAll(fresh, categories, rules, memory)
  const records = fresh.map((row, i) => {
    const { categoryId, reason } = sorted[i]
    // Unsure: nothing matched, or money to/from a person that only "memory" sorted
    // (sending a friend €10 can be a dinner one time and a gift the next)
    const unsure = reason === 'none' || (row.kind === 'transfer' && reason !== 'rule')
    return {
      date: row.date,
      amount: row.amount,
      direction: row.direction,
      merchant: row.merchant || null,
      description: row.description || null,
      category_id: categoryId,
      source: 'sync',
      import_hash: row.importHash,
      needs_review: unsure,
    }
  })
  for (let i = 0; i < records.length; i += 200) {
    const { error } = await supabase
      .from('transactions')
      .upsert(records.slice(i, i + 200), { onConflict: 'user_id,import_hash', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
  }
  return { connected: true, added: records.length, toReview: records.filter((r) => r.needs_review).length }
}

type SyncRow = ImportRow & { kind: BankTransaction['kind'] }

/** Server payments -> the same row shape the CSV import uses, with a fingerprint. */
async function toRows(list: BankTransaction[]): Promise<SyncRow[]> {
  const seen = new Map<string, number>()
  const rows: SyncRow[] = []
  for (const t of list) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date) || !(t.amount > 0)) continue
    const merchant = t.party || t.reference || 'N26'
    let fingerprint: string
    if (t.ref) {
      fingerprint = `eb|${t.ref}`
    } else {
      // No bank id: same idea as the CSV import (count repeats so two equal tickets stay two)
      const identity = [t.date, t.amount.toFixed(2), t.direction, t.party, t.reference].join('|')
      const repeat = seen.get(identity) ?? 0
      seen.set(identity, repeat + 1)
      fingerprint = `ebx|${identity}|${repeat}`
    }
    rows.push({
      date: t.date,
      amount: t.amount,
      direction: t.direction,
      merchant,
      description: t.reference && t.reference !== merchant ? `${merchant} — ${t.reference}` : merchant,
      fileCategory: '',
      importHash: await sha256(fingerprint),
      kind: t.kind,
    })
  }
  return rows
}

/**
 * Drops payments I already have from a CSV import or added by hand: same amount,
 * same direction, within a few days (exact day first). Each existing row can
 * only "use up" one bank payment, so two real €1,20 coffees stay two.
 */
async function withoutRecorded(rows: SyncRow[], dateFrom: string): Promise<SyncRow[]> {
  if (rows.length === 0) return rows
  const start = new Date(`${dateFrom}T00:00:00`)
  start.setDate(start.getDate() - SAME_PAYMENT_DAYS)
  const { data, error } = await supabase
    .from('transactions')
    .select('date, amount, direction')
    .in('source', ['csv', 'manual'])
    .gte('date', toISODate(start))
  if (error) throw new Error(error.message)

  const cents = (n: number) => Math.round(Number(n) * 100)
  const existing = (data ?? []).map((r) => ({ day: dayNumber(r.date as string), cents: cents(r.amount), direction: r.direction, used: false }))
  const keep = new Set(rows)
  for (const maxGap of [0, SAME_PAYMENT_DAYS]) {
    for (const row of rows) {
      if (!keep.has(row)) continue
      const match = existing.find(
        (e) => !e.used && e.direction === row.direction && e.cents === cents(row.amount) && Math.abs(e.day - dayNumber(row.date)) <= maxGap,
      )
      if (match) {
        match.used = true
        keep.delete(row)
      }
    }
  }
  return rows.filter((r) => keep.has(r))
}

function dayNumber(iso: string): number {
  return Math.round(new Date(`${iso}T12:00:00Z`).getTime() / 86_400_000)
}

/** "3 new payments, 1 to review" */
export function describe(result: SyncResult): string {
  if (!result.connected) return result.expired ? 'N26’s permission has ended. Reconnect to keep syncing.' : 'N26 isn’t connected.'
  if (result.added === 0) return 'All up to date. No new payments.'
  const payments = `${result.added} new ${result.added === 1 ? 'payment' : 'payments'}`
  return result.toReview ? `${payments}, ${result.toReview} to review.` : `${payments}, all sorted.`
}

// --- "To review" ---

/** How many payments wait for a look. */
export async function countToReview(): Promise<number> {
  const { count, error } = await supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('needs_review', true)
  if (error) throw new Error(error.message)
  return count ?? 0
}

/** Confirms a payment's category (or sets one), and takes it off the list. */
export async function markReviewed(id: string, categoryId: string | null): Promise<string> {
  const { error } = await supabase.from('transactions').update({ category_id: categoryId, needs_review: false }).eq('id', id)
  return error ? `Couldn’t save: ${error.message}. Check your connection and try again.` : ''
}

// --- Syncing by itself ---

let running: Promise<SyncResult> | null = null

/** One sync at a time (opening the app twice quickly doesn't sync twice). */
export function syncOnce(categories: Category[]): Promise<SyncResult> {
  running ??= syncBank(categories).finally(() => (running = null))
  return running
}

/**
 * Syncs when the app opens or comes back to the screen, if the last sync is older
 * than a few hours. Quiet: only reports when something new arrived.
 */
export function useAutoSync(categories: Category[] | null, onResult: (result: SyncResult) => void) {
  const report = useRef(onResult)
  useEffect(() => {
    report.current = onResult
  })
  useEffect(() => {
    if (!categories) return
    async function maybeSync() {
      if (document.visibilityState !== 'visible') return
      try {
        const connection = await fetchConnection()
        if (!connection || connection.status !== 'active') return
        const last = connection.last_synced_at ? new Date(connection.last_synced_at).getTime() : 0
        if (Date.now() - last < AUTO_SYNC_MINUTES * 60_000) return
        report.current(await syncOnce(categories!))
      } catch {
        // Quiet in the background; the Bank screen shows problems when I sync by hand
      }
    }
    void maybeSync()
    document.addEventListener('visibilitychange', maybeSync)
    return () => document.removeEventListener('visibilitychange', maybeSync)
  }, [categories])
}
