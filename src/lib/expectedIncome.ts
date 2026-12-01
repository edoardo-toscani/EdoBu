// Expected income: money I know will come in each month (parents, later a salary),
// with the months it applies to and roughly which day. Once a payment in its
// category arrives that month, it counts as received (see 0009_expected_income.sql).
import { useEffect, useState } from 'react'
import { expandSplits } from './splits'
import { supabase } from './supabase'
import type { Transaction } from './types'

export type ExpectedIncome = {
  id: string
  name: string
  amount: number
  day_of_month: number
  start_month: string // "YYYY-MM-01"
  end_month: string | null // "YYYY-MM-01", or null = no end
  category_id: string
}

export type ExpectedFields = Omit<ExpectedIncome, 'id'>

export async function fetchExpectedIncome(): Promise<ExpectedIncome[]> {
  const { data, error } = await supabase
    .from('expected_income')
    .select('id, name, amount, day_of_month, start_month, end_month, category_id')
    .order('start_month')
  if (error) throw new Error(error.message)
  return (data as ExpectedIncome[]).map((e) => ({ ...e, amount: Number(e.amount) }))
}

/** Saves a new entry (id null) or changes one. Returns an error sentence, or ''. */
export async function saveExpectedIncome(id: string | null, fields: ExpectedFields): Promise<string> {
  const { error } = id
    ? await supabase.from('expected_income').update(fields).eq('id', id)
    : await supabase.from('expected_income').insert(fields)
  return error ? `${error.message}. Check your connection and try again.` : ''
}

export async function deleteExpectedIncome(id: string): Promise<string> {
  const { error } = await supabase.from('expected_income').delete().eq('id', id)
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** Expected income, reloaded whenever `version` goes up. null while loading. */
export function useExpectedIncome(version: number) {
  const [entries, setEntries] = useState<ExpectedIncome[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    fetchExpectedIncome()
      .then((list) => !cancelled && (setEntries(list), setError('')))
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [version])
  return { entries, error }
}

/** "YYYY-MM-01" for a year and month (0 = January). */
export function monthKey(year: number, month: number): string {
  const d = new Date(year, month, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

/** Does this entry apply in this month? */
export function appliesIn(entry: ExpectedIncome, key: string): boolean {
  return entry.start_month <= key && (entry.end_month === null || key <= entry.end_month)
}

/** The day it's due in that month (the 31st becomes the 30th in a 30-day month). */
export function dueDay(entry: ExpectedIncome, year: number, month: number): number {
  return Math.min(entry.day_of_month, new Date(year, month + 1, 0).getDate())
}

export type ExpectedStatus = {
  entry: ExpectedIncome
  due: string // "YYYY-MM-DD"
  received: number // what arrived in its category this month (up to the expected amount)
  remaining: number // still to come (0 when it has arrived)
  payments: Transaction[] // the payments that counted
}

/**
 * For one month: each expected income, what arrived and what's still to come.
 * Payments in the entry's category that month count towards it (several entries
 * in the same category share them, in order of due day).
 */
export function expectedStatuses(entries: ExpectedIncome[], year: number, month: number, monthRows: Transaction[]): ExpectedStatus[] {
  const key = monthKey(year, month)
  const incoming = expandSplits(monthRows).filter((t) => t.direction === 'in')
  const leftByCategory = new Map<string, Transaction[]>()
  for (const t of incoming) {
    if (!t.category_id) continue
    leftByCategory.set(t.category_id, [...(leftByCategory.get(t.category_id) ?? []), t])
  }
  const cents = (n: number) => Math.round(n * 100)

  return entries
    .filter((e) => appliesIn(e, key))
    .sort((a, b) => a.day_of_month - b.day_of_month)
    .map((entry) => {
      const day = dueDay(entry, year, month)
      const pool = leftByCategory.get(entry.category_id) ?? []
      let gotCents = 0
      const payments: Transaction[] = []
      while (pool.length && gotCents < cents(entry.amount) * 0.9) {
        const t = pool.shift()!
        gotCents += cents(t.amount)
        payments.push(t)
      }
      const expectedCents = cents(entry.amount)
      // 90% or more counts as arrived (a transfer can be a bit less than planned)
      const remainingCents = gotCents >= expectedCents * 0.9 ? 0 : expectedCents - gotCents
      return {
        entry,
        due: `${key.slice(0, 8)}${String(day).padStart(2, '0')}`,
        received: Math.min(gotCents, expectedCents) / 100,
        remaining: remainingCents / 100,
        payments,
      }
    })
}

/** Total expected in a month (for "coming months" in Plan). */
export function expectedTotal(entries: ExpectedIncome[], year: number, month: number): number {
  const key = monthKey(year, month)
  return entries.filter((e) => appliesIn(e, key)).reduce((sum, e) => sum + Math.round(e.amount * 100), 0) / 100
}
