// Reading transactions from Supabase.
import { useEffect, useState } from 'react'
import { monthRange } from './format'
import { supabase } from './supabase'
import type { Month, Transaction } from './types'

// transaction_splits(...) brings each transaction's parts along in the same request
// paybacks: what was paid back of a payment, and what part of money in is a payback
const COLUMNS: string =
  'id, date, amount, direction, description, merchant, category_id, note, source, transaction_splits(id, category_id, amount, note), ' +
  'paid_back:paybacks!paybacks_expense_fk(amount), paying_back:paybacks!paybacks_refund_fk(amount)'

/** Turns a database row into a Transaction: numbers as numbers, parts under `splits`. */
export function toTransaction(row: Record<string, unknown>): Transaction {
  const { transaction_splits, paid_back, paying_back, ...rest } = row
  const parts = (transaction_splits ?? []) as Record<string, unknown>[]
  const total = (links: unknown) => ((links ?? []) as { amount: unknown }[]).reduce((sum, l) => sum + Math.round(Number(l.amount) * 100), 0) / 100
  return {
    ...rest,
    amount: Number(row.amount), // Postgres "numeric" can arrive as text
    splits: parts.map((s) => ({ ...s, amount: Number(s.amount) })),
    paid_back: total(paid_back),
    paying_back: total(paying_back),
  } as Transaction
}

type QueryResult = PromiseLike<{
  data: Record<string, unknown>[] | null
  error: { message: string } | null
}>

/**
 * Runs a transactions query and re-runs it whenever `key` changes
 * (e.g. a different month, or `version` going up after I save something).
 * rows is null while loading.
 */
function useTransactionsQuery(key: string, runQuery: () => QueryResult) {
  const [rows, setRows] = useState<Transaction[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false // ignore answers that arrive after I've moved on
    runQuery().then(({ data, error }) => {
      if (cancelled) return
      if (error) {
        setError(error.message)
      } else {
        setError('')
        setRows((data ?? []).map(toTransaction))
      }
    })
    return () => {
      cancelled = true
    }
    // `key` fully describes the query, so it's the only thing to watch.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return { rows, error }
}

const PAGE_SIZE = 1000 // Supabase sends at most 1000 rows per request

/** Raw rows from `start` up to (not including) `end`, newest first, fetched page by page. */
async function fetchRangeRows(start: string, end: string) {
  const all: Record<string, unknown>[] = []
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('transactions')
      .select(COLUMNS)
      .gte('date', start)
      .lt('date', end)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id') // a fixed order, so pages never overlap or skip rows
      .range(from, from + PAGE_SIZE - 1)
    if (error) return { data: null, error }
    all.push(...(data as unknown as Record<string, unknown>[]))
    if (data.length < PAGE_SIZE) return { data: all, error: null } // last page
  }
}

/** All transactions from `start` up to (not including) `end`, newest first (outside React). */
export async function fetchRange(start: string, end: string): Promise<Transaction[]> {
  const { data, error } = await fetchRangeRows(start, end)
  if (error) throw new Error(error.message)
  return data.map(toTransaction)
}

/** All transactions from `start` up to (not including) `end`, newest first. */
export function useRangeTransactions(start: string, end: string, version: number) {
  return useTransactionsQuery(`${start}|${end}|${version}`, () => fetchRangeRows(start, end))
}

/** All transactions in one month, newest first. */
export function useMonthTransactions(month: Month, version: number) {
  const { start, end } = monthRange(month)
  return useRangeTransactions(start, end, version)
}

/** Every transaction with the same shop/person (all time, newest first), for "More from this shop". */
export async function fetchMerchantHistory(merchant: string): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select(COLUMNS)
    .eq('merchant', merchant)
    .order('date', { ascending: false })
    .limit(500)
  if (error) throw new Error(error.message)
  return (data as unknown as Record<string, unknown>[]).map(toTransaction)
}

/** Payments the bank sync flagged "to review", newest first. */
export async function fetchToReview(): Promise<Transaction[]> {
  const { data, error } = await supabase
    .from('transactions')
    .select(COLUMNS)
    .eq('needs_review', true)
    .order('date', { ascending: false })
    .limit(200)
  if (error) throw new Error(error.message)
  return (data as unknown as Record<string, unknown>[]).map(toTransaction)
}

/** How often each category was used since `start` (to put the usual ones first). */
export async function fetchCategoryUsage(start: string): Promise<Map<string, number>> {
  const { data, error } = await supabase.from('transactions').select('category_id').gte('date', start).not('category_id', 'is', null)
  if (error) throw new Error(error.message)
  const usage = new Map<string, number>()
  for (const row of data) usage.set(row.category_id as string, (usage.get(row.category_id as string) ?? 0) + 1)
  return usage
}
