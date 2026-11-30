// Reading transactions from Supabase, and adding up a month.
import { useEffect, useState } from 'react'
import { monthRange } from './format'
import { supabase } from './supabase'
import type { Category, Month, Transaction } from './types'

const COLUMNS = 'id, date, amount, direction, description, merchant, category_id, note, source'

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
        // Postgres "numeric" can arrive as text; make sure amount is a number.
        setRows((data ?? []).map((row) => ({ ...row, amount: Number(row.amount) }) as Transaction))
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

/** All transactions in one month, newest first. */
export function useMonthTransactions(month: Month, version: number) {
  const { start, end } = monthRange(month)
  return useTransactionsQuery(`${start}|${version}`, () =>
    supabase
      .from('transactions')
      .select(COLUMNS)
      .gte('date', start)
      .lt('date', end)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
  )
}

/** The latest few transactions, whatever the month. */
export function useRecentTransactions(count: number, version: number) {
  return useTransactionsQuery(`recent|${count}|${version}`, () =>
    supabase
      .from('transactions')
      .select(COLUMNS)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(count),
  )
}

/**
 * Money in, money out and what's left. Savings/transfers and money held for
 * others are left out: they aren't really income or spending.
 * Works in cents so 0,10 + 0,20 is exactly 0,30.
 */
export function monthTotals(rows: Transaction[], categories: Category[]) {
  const typeById = new Map(categories.map((c) => [c.id, c.type]))
  let inCents = 0
  let outCents = 0
  for (const t of rows) {
    const type = t.category_id ? typeById.get(t.category_id) : undefined
    if (type === 'transfer' || type === 'held') continue
    const cents = Math.round(t.amount * 100)
    if (t.direction === 'in') inCents += cents
    else outCents += cents
  }
  return { moneyIn: inCents / 100, moneyOut: outCents / 100, left: (inCents - outCents) / 100 }
}
