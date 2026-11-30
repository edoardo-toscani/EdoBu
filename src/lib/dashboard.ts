// All the numbers on the dashboard for one month, worked out from its transactions.
// Everything is added up in cents, so 0,10 + 0,20 is exactly 0,30.
import { GROUP_COLOURS, GROUP_LABELS, SPEND_GROUPS, categoryColour } from './categories'
import { currentMonth } from './format'
import type { Category, Month, SpendGroup, Transaction } from './types'

export type Slice = { key: string; name: string; colour: string; amount: number }

export type Dashboard = {
  moneyIn: number
  moneyOut: number // spending: money out, minus savings transfers and money held for others
  left: number // moneyIn - moneyOut
  income: number // real income only (Family support, Sales…), no paybacks
  savingsRate: number | null // left ÷ income; null when there was no income
  categories: Slice[] // top 7 categories + "Other", largest first
  uncategorized: number // spending with no category yet
  groups: Record<SpendGroup | 'none', number>
  daily: { day: number; amount: number }[] // spending per day of the month
  comparison: { previous: number; change: number | null; samePoint: boolean }
}

const MAX_CATEGORY_BARS = 7 // DESIGN.md: top 7 + "Other", never more than 8 colours

export function buildDashboard(
  month: Month,
  rows: Transaction[],
  previousRows: Transaction[],
  categories: Category[],
): Dashboard {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const daysInMonth = new Date(month.year, month.month + 1, 0).getDate()

  let inCents = 0
  let outCents = 0
  let incomeCents = 0
  let uncategorizedCents = 0
  const perCategory = new Map<string, number>()
  const groups = { needs: 0, fun: 0, fixed: 0, none: 0 }
  const daily = Array.from({ length: daysInMonth }, () => 0)

  for (const t of rows) {
    const category = t.category_id ? byId.get(t.category_id) : undefined
    if (category?.type === 'transfer' || category?.type === 'held') continue // not my money / not spending
    const cents = Math.round(t.amount * 100)

    if (t.direction === 'in') {
      inCents += cents
      if (category?.type === 'income') incomeCents += cents
      continue
    }

    outCents += cents
    daily[Number(t.date.slice(8, 10)) - 1] += cents
    groups[category?.spend_group ?? 'none'] += cents
    if (category) perCategory.set(category.id, (perCategory.get(category.id) ?? 0) + cents)
    else uncategorizedCents += cents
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

  const left = (inCents - outCents) / 100
  const income = incomeCents / 100

  return {
    moneyIn: inCents / 100,
    moneyOut: outCents / 100,
    left,
    income,
    savingsRate: income > 0 ? left / income : null,
    categories: slices,
    uncategorized: uncategorizedCents / 100,
    groups: {
      needs: groups.needs / 100,
      fun: groups.fun / 100,
      fixed: groups.fixed / 100,
      none: groups.none / 100,
    },
    daily: daily.map((cents, i) => ({ day: i + 1, amount: cents / 100 })),
    comparison: compare(month, outCents, previousRows, byId),
  }
}

/**
 * Spending compared with last month. For the month we're in, compare with last
 * month *up to the same day*, so 10 days of November aren't measured against
 * all of October.
 */
function compare(month: Month, outCents: number, previousRows: Transaction[], byId: Map<string, Category>) {
  const now = currentMonth()
  const samePoint = month.year === now.year && month.month === now.month
  const cutoffDay = samePoint ? new Date().getDate() : 31

  let previousCents = 0
  for (const t of previousRows) {
    if (t.direction !== 'out') continue
    const type = t.category_id ? byId.get(t.category_id)?.type : undefined
    if (type === 'transfer' || type === 'held') continue
    if (Number(t.date.slice(8, 10)) > cutoffDay) continue
    previousCents += Math.round(t.amount * 100)
  }
  return {
    previous: previousCents / 100,
    change: previousCents > 0 ? (outCents - previousCents) / previousCents : null,
    samePoint,
  }
}

export type GroupKey = SpendGroup | 'none'

export const GROUP_ORDER: GroupKey[] = [...SPEND_GROUPS, 'none']

export const groupName = (g: GroupKey) => (g === 'none' ? 'No group' : GROUP_LABELS[g])

export const groupColour = (g: GroupKey) => (g === 'none' ? 'var(--color-cat-none)' : GROUP_COLOURS[g])
