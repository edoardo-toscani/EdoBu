// All the numbers on the dashboard for one period (week, month or year),
// worked out from its transactions. Everything is added up in cents,
// so 0,10 + 0,20 is exactly 0,30.
import { categoryColour } from './categories'
import { groupColour } from './groups'
import { expandSplits } from './splits'
import { bucketIndex, buckets, daysBetween, fromISODate, isCurrentPeriod, shiftPeriod, type Period } from './period'
import type { Category, Group, Transaction } from './types'

export type Slice = { key: string; name: string; colour: string; amount: number }

/** One part of the groups bar: one of my groups, "No group" or "Not sorted yet". */
export type GroupPart = { key: string; name: string; colour: string; amount: number }

export type TrendPoint = { index: number; label: string; tooltip: string; amount: number }

export type Dashboard = {
  moneyIn: number
  moneyOut: number // spending: money out, minus savings transfers and money held for others
  left: number // moneyIn - moneyOut
  income: number // real income only (Family support, Sales…), no paybacks
  savingsRate: number | null // left ÷ income; null when there was no income
  categories: Slice[] // top 7 categories + "Other", largest first
  uncategorized: number // spending with no category yet
  groups: GroupPart[] // my groups largest first, then "No group" and "Not sorted yet"
  trend: TrendPoint[] // spending per day (week, month) or per month (year)
  comparison: { previous: number; change: number | null; samePoint: boolean }
}

const MAX_CATEGORY_BARS = 7 // DESIGN.md: top 7 + "Other", never more than 8 colours

/** Spending only: money out that isn't a savings transfer or money held for others. */
function isSpending(t: Transaction, byId: Map<string, Category>): boolean {
  if (t.direction !== 'out') return false
  const type = t.category_id ? byId.get(t.category_id)?.type : undefined
  return type !== 'transfer' && type !== 'held'
}

export function buildDashboard(
  period: Period,
  transactions: Transaction[],
  previousTransactions: Transaction[],
  categories: Category[],
  groupList: Group[],
): Dashboard {
  // A split transaction counts as its parts, each in its own category
  const rows = expandSplits(transactions)
  const previousRows = expandSplits(previousTransactions)
  const byId = new Map(categories.map((c) => [c.id, c]))
  const points = buckets(period)

  let inCents = 0
  let outCents = 0
  let incomeCents = 0
  const perCategory = new Map<string, number>()
  const perGroup = new Map<string, number>() // group id, 'none' or 'uncategorized' -> cents
  const addToGroup = (key: string, cents: number) => perGroup.set(key, (perGroup.get(key) ?? 0) + cents)
  const trend = points.map(() => 0)

  for (const t of rows) {
    const category = t.category_id ? byId.get(t.category_id) : undefined
    if (category?.type === 'transfer' || category?.type === 'held') continue // not spending, not income
    const cents = Math.round(t.amount * 100)

    if (t.direction === 'in') {
      inCents += cents
      if (category?.type === 'income') incomeCents += cents
      continue
    }

    outCents += cents
    trend[bucketIndex(period, t.date)] += cents
    if (category) {
      perCategory.set(category.id, (perCategory.get(category.id) ?? 0) + cents)
      addToGroup(category.group_id ?? 'none', cents)
    } else {
      addToGroup('uncategorized', cents)
    }
  }

  // Category bars: largest first, top 7, the rest added up as "Other"
  const sorted = [...perCategory.entries()].sort((a, b) => b[1] - a[1])
  const slices: Slice[] = sorted.slice(0, MAX_CATEGORY_BARS).map(([id, cents]) => {
    const category = byId.get(id)!
    return { key: id, name: category.name, colour: categoryColour(category), amount: cents / 100 }
  })
  const restCents = sorted.slice(MAX_CATEGORY_BARS).reduce((sum, [, cents]) => sum + cents, 0)
  if (restCents > 0) {
    const count = sorted.length - MAX_CATEGORY_BARS
    slices.push({ key: 'other', name: `Other (${count} more)`, colour: 'var(--color-cat-none)', amount: restCents / 100 })
  }

  // Groups bar: my groups largest first, then the two "leftover" parts at the end
  const groups: GroupPart[] = groupList
    .map((g) => ({ key: g.id, name: g.name, colour: groupColour(g), amount: (perGroup.get(g.id) ?? 0) / 100 }))
    .filter((g) => g.amount > 0)
    .sort((a, b) => b.amount - a.amount)
  const none = (perGroup.get('none') ?? 0) / 100
  const unsorted = (perGroup.get('uncategorized') ?? 0) / 100
  if (none > 0) groups.push({ key: 'none', name: 'No group', colour: 'var(--color-pencil)', amount: none })
  if (unsorted > 0) groups.push({ key: 'uncategorized', name: 'Not sorted yet', colour: 'var(--color-cat-none)', amount: unsorted })

  const left = (inCents - outCents) / 100
  const income = incomeCents / 100

  return {
    moneyIn: inCents / 100,
    moneyOut: outCents / 100,
    left,
    income,
    savingsRate: income > 0 ? left / income : null,
    categories: slices,
    uncategorized: unsorted,
    groups,
    trend: points.map((p, i) => ({ ...p, amount: trend[i] / 100 })),
    comparison: compare(period, outCents, previousRows, byId),
  }
}

/**
 * Spending compared with the previous period. While a period is still running,
 * compare with the previous one *up to the same point* (e.g. Monday–Wednesday
 * vs last Monday–Wednesday), so a part-week isn't measured against a full one.
 */
function compare(period: Period, outCents: number, previousRows: Transaction[], byId: Map<string, Category>) {
  const samePoint = isCurrentPeriod(period)
  // Count from today's date, not the current time: on a Monday evening we're still
  // on day 0 of the week, not "0.8 days in" rounded up to Tuesday.
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const elapsedDays = daysBetween(period.start, today) // 0 = first day of the period
  const previousStart = shiftPeriod(period, -1).start

  let previousCents = 0
  for (const t of previousRows) {
    if (!isSpending(t, byId)) continue
    if (samePoint && daysBetween(previousStart, fromISODate(t.date)) > elapsedDays) continue
    previousCents += Math.round(t.amount * 100)
  }
  return {
    previous: previousCents / 100,
    change: previousCents > 0 ? (outCents - previousCents) / previousCents : null,
    samePoint,
  }
}
