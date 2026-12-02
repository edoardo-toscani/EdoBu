// Formatting money and dates the way DESIGN.md asks for.
import { MASKED_MONEY, amountsHidden } from './privacy'
import type { Month } from './types'

const MINUS = '−' // a real minus sign, not a hyphen

/** 1234.5 -> "€1.234,50". Pass sign "+" or "−" to put it in front: "−€25,20". */
export function formatMoney(amount: number, sign: '+' | '−' | '' = ''): string {
  if (amountsHidden()) return `${sign}${MASKED_MONEY}` // "Hide amounts" is on
  const [whole, cents] = Math.abs(amount).toFixed(2).split('.')
  const withDots = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${sign}€${withDots},${cents}`
}

/** Amount for a signed total: negative numbers get the minus sign. */
export function formatSigned(amount: number): string {
  return amount < 0 ? formatMoney(amount, MINUS) : formatMoney(amount)
}

export function formatTransactionAmount(amount: number, direction: 'in' | 'out'): string {
  return formatMoney(amount, direction === 'in' ? '+' : MINUS)
}

/**
 * What I type in the amount box -> a number, or null if it isn't a valid amount.
 * Accepts "12", "12,5", "12,50", "12.50", "1.234,56", "€ 8".
 */
export function parseAmount(text: string): number | null {
  let s = text.replace(/[€\s]/g, '')
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const value = Number(s)
  return value > 0 ? value : null
}

/** 12.5 -> "12,50" for putting back in the amount box when editing. */
export function amountForInput(amount: number): string {
  return amount.toFixed(2).replace('.', ',')
}

// --- Dates ------------------------------------------------------------------
// Dates are stored as "YYYY-MM-DD" text. We build them from the *local* date,
// so a transaction added at 00:30 in Italy isn't saved as the day before.

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

function fromISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** "Today", "Yesterday", or e.g. "Monday 24 November" */
export function dayLabel(iso: string): string {
  const today = todayISO()
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (iso === today) return 'Today'
  if (iso === toISODate(yesterday)) return 'Yesterday'
  const date = fromISODate(iso)
  const sameYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: sameYear ? undefined : 'numeric',
  })
}

export function currentMonth(): Month {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() }
}

export function shiftMonth({ year, month }: Month, by: number): Month {
  const d = new Date(year, month + by, 1)
  return { year: d.getFullYear(), month: d.getMonth() }
}

/** "November 2026" */
export function monthLabel({ year, month }: Month): string {
  return new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

/** First day of the month, and first day of the next month (end is not included). */
export function monthRange(m: Month): { start: string; end: string } {
  return {
    start: toISODate(new Date(m.year, m.month, 1)),
    end: toISODate(new Date(m.year, m.month + 1, 1)),
  }
}
