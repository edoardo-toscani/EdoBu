// Reading transactions from Supabase.
import { useEffect, useState } from 'react'
import { monthRange } from './format'
import { supabase } from './supabase'
import type { Month, Transaction } from './types'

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

const PAGE_SIZE = 1000 // Supabase sends at most 1000 rows per request

/** All transactions from `start` up to (not including) `end`, newest first. */
export function useRangeTransactions(start: string, end: string, version: number) {
  return useTransactionsQuery(`${start}|${end}|${version}`, async () => {
    // Fetch page after page until a page comes back less than full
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
      all.push(...data)
      if (data.length < PAGE_SIZE) return { data: all, error: null }
    }
  })
}

/** All transactions in one month, newest first. */
export function useMonthTransactions(month: Month, version: number) {
  const { start, end } = monthRange(month)
  return useRangeTransactions(start, end, version)
}
