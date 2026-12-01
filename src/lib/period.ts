// Periods for the dashboard: a week (Monday–Sunday), a month or a year.
// A period is its kind plus its first day; everything else is worked out from that.
import { toISODate } from './format'

export type PeriodKind = 'week' | 'month' | 'year'

export type Period = { kind: PeriodKind; start: Date } // start = local midnight of the first day

export const PERIOD_KINDS: PeriodKind[] = ['week', 'month', 'year']

export const KIND_LABELS: Record<PeriodKind, string> = { week: 'Week', month: 'Month', year: 'Year' }

/** The week, month or year that contains a date. */
export function periodContaining(kind: PeriodKind, date: Date): Period {
  const y = date.getFullYear()
  const m = date.getMonth()
  if (kind === 'year') return { kind, start: new Date(y, 0, 1) }
  if (kind === 'month') return { kind, start: new Date(y, m, 1) }
  const daysSinceMonday = (date.getDay() + 6) % 7 // getDay(): Sunday = 0
  return { kind, start: new Date(y, m, date.getDate() - daysSinceMonday) }
}

export function currentPeriod(kind: PeriodKind): Period {
  return periodContaining(kind, new Date())
}

/** One period earlier (by = -1) or later (by = 1). */
export function shiftPeriod(p: Period, by: number): Period {
  const s = p.start
  if (p.kind === 'year') return { kind: p.kind, start: new Date(s.getFullYear() + by, 0, 1) }
  if (p.kind === 'month') return { kind: p.kind, start: new Date(s.getFullYear(), s.getMonth() + by, 1) }
  return { kind: p.kind, start: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7 * by) }
}

/**
 * Moves a date by whole weeks, months or years, keeping the day where possible:
 * 31 May minus a month is 30 April, not 1 May.
 */
export function moveDate(date: Date, kind: PeriodKind, by: number): Date {
  if (kind === 'week') return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7 * by)
  const y = date.getFullYear() + (kind === 'year' ? by : 0)
  const m = date.getMonth() + (kind === 'month' ? by : 0)
  const lastDay = new Date(y, m + 1, 0).getDate()
  return new Date(y, m, Math.min(date.getDate(), lastDay))
}

/** First day of the period, and first day of the next one (end not included). */
export function periodRange(p: Period): { start: string; end: string } {
  return { start: toISODate(p.start), end: toISODate(shiftPeriod(p, 1).start) }
}

export function isCurrentPeriod(p: Period): boolean {
  return toISODate(currentPeriod(p.kind).start) === toISODate(p.start)
}

/** Whole days from a to b (rounded, so clock changes don't matter). */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000)
}

export function fromISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// --- Words ------------------------------------------------------------------

const thisYear = () => new Date().getFullYear()
const dayMonth = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

/** "2026", "November 2026", or "24–30 Nov" / "27 Oct – 2 Nov 2025" */
export function periodLabel(p: Period): string {
  if (p.kind === 'year') return String(p.start.getFullYear())
  if (p.kind === 'month') return p.start.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const last = new Date(p.start.getFullYear(), p.start.getMonth(), p.start.getDate() + 6)
  const year = last.getFullYear() === thisYear() ? '' : ` ${last.getFullYear()}`
  if (last.getMonth() === p.start.getMonth()) return `${p.start.getDate()}–${dayMonth(last)}${year}`
  return `${dayMonth(p.start)} – ${dayMonth(last)}${year}`
}

/** "this week" / "in May" / "in 2025" / "in the week of 17 Nov" */
export function periodPhrase(p: Period): string {
  if (isCurrentPeriod(p)) return `this ${p.kind}`
  if (p.kind === 'year') return `in ${p.start.getFullYear()}`
  if (p.kind === 'month') {
    const name = p.start.toLocaleDateString('en-GB', { month: 'long' })
    return p.start.getFullYear() === thisYear() ? `in ${name}` : `in ${name} ${p.start.getFullYear()}`
  }
  return `in the week of ${dayMonth(p.start)}`
}

/** How the previous period is named in "Spending vs …" */
export function previousName(p: Period, samePoint: boolean): string {
  if (samePoint) return `same point last ${p.kind}`
  const prev = shiftPeriod(p, -1)
  if (p.kind === 'year') return String(prev.start.getFullYear())
  if (p.kind === 'month') return prev.start.toLocaleDateString('en-GB', { month: 'long' })
  return `week of ${dayMonth(prev.start)}`
}

// --- Chart buckets ----------------------------------------------------------
// Week: 7 days. Month: each day. Year: 12 months.

export type Bucket = { index: number; label: string; tooltip: string }

export function buckets(p: Period): Bucket[] {
  const s = p.start
  if (p.kind === 'year') {
    return Array.from({ length: 12 }, (_, i) => {
      const d = new Date(s.getFullYear(), i, 1)
      return {
        index: i,
        label: d.toLocaleDateString('en-GB', { month: 'narrow' }),
        tooltip: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
      }
    })
  }
  const count = p.kind === 'week' ? 7 : new Date(s.getFullYear(), s.getMonth() + 1, 0).getDate()
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i)
    return {
      index: i,
      label: p.kind === 'week' ? d.toLocaleDateString('en-GB', { weekday: 'short' }) : String(d.getDate()),
      tooltip: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
    }
  })
}

/** Which bucket a transaction date falls into. */
export function bucketIndex(p: Period, iso: string): number {
  if (p.kind === 'year') return Number(iso.slice(5, 7)) - 1
  return daysBetween(p.start, fromISODate(iso))
}

// --- Remembering the last choice on this device -------------------------------

const STORAGE_KEY = 'edobu.periodKind'

export function rememberedKind(): PeriodKind {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return PERIOD_KINDS.find((k) => k === saved) ?? 'month'
  } catch {
    return 'month' // storage can be blocked (private mode); then just use Month
  }
}

export function rememberKind(kind: PeriodKind): void {
  try {
    localStorage.setItem(STORAGE_KEY, kind)
  } catch {
    // not important if it can't be saved
  }
}
