// Trends: spending per month over the last 6 or 12 months, per group and per
// category, plus money in. The month I'm in is included but marked as not
// finished, and left out of averages (it would pull them down).
import { categoryColour } from './categories'
import { isSpending } from './dashboard'
import { groupColour } from './groups'
import { expandSplits } from './splits'
import type { Category, Group, Transaction } from './types'

export type TrendMonth = { key: string; label: string; long: string; finished: boolean }

export type Series = { key: string; name: string; colour: string; values: number[]; opacity?: number }

export type Trends = {
  months: TrendMonth[]
  total: number[] // spending per month
  moneyIn: number[]
  groups: Series[] // largest first (plus "No group" / "Not sorted yet" at the end)
  categories: Series[] // every category with spending, largest first
}

export function lastMonths(count: number, today = new Date()): TrendMonth[] {
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - (count - 1 - i), 1)
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: d.toLocaleDateString('en-GB', { month: 'short' }),
      long: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }),
      finished: i < count - 1,
    }
  })
}

export function buildTrends(rows: Transaction[], categories: Category[], groupList: Group[], months: TrendMonth[]): Trends {
  const index = new Map(months.map((m, i) => [m.key, i]))
  const byId = new Map(categories.map((c) => [c.id, c]))
  const zeros = () => months.map(() => 0)
  const total = zeros()
  const moneyIn = zeros()
  const perGroup = new Map<string, number[]>()
  const perCategory = new Map<string, number[]>()
  const add = (map: Map<string, number[]>, key: string, i: number, cents: number) => {
    if (!map.has(key)) map.set(key, zeros())
    map.get(key)![i] += cents
  }

  for (const t of expandSplits(rows)) {
    const i = index.get(t.date.slice(0, 7))
    if (i === undefined) continue
    const category = t.category_id ? byId.get(t.category_id) : undefined
    const cents = Math.round(t.amount * 100)
    if (t.direction === 'in') {
      if (category?.type !== 'transfer' && category?.type !== 'held') moneyIn[i] += cents
      continue
    }
    if (!isSpending(t, byId)) continue
    total[i] += cents
    add(perGroup, category ? (category.group_id ?? 'none') : 'uncategorized', i, cents)
    add(perCategory, category?.id ?? 'uncategorized', i, cents)
  }

  const euros = (list: number[]) => list.map((c) => c / 100)
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
  const groups: Series[] = groupList
    .filter((g) => perGroup.has(g.id))
    .map((g) => ({ key: g.id, name: g.name, colour: groupColour(g), values: euros(perGroup.get(g.id)!) }))
    .sort((a, b) => sum(b.values) - sum(a.values))
  if (perGroup.has('none')) groups.push({ key: 'none', name: 'No group', colour: 'var(--color-muted)', values: euros(perGroup.get('none')!) })
  if (perGroup.has('uncategorized')) {
    groups.push({ key: 'uncategorized', name: 'Not sorted yet', colour: 'var(--color-cat-none)', values: euros(perGroup.get('uncategorized')!) })
  }

  const categorySeries: Series[] = [...perCategory.entries()]
    .map(([id, values]) => {
      const category = byId.get(id)
      return {
        key: id,
        name: category?.name ?? 'Not sorted yet',
        colour: category ? categoryColour(category) : 'var(--color-cat-none)',
        values: euros(values),
      }
    })
    .sort((a, b) => sum(b.values) - sum(a.values))

  return { months, total: euros(total), moneyIn: euros(moneyIn), groups, categories: categorySeries }
}

/** The categories inside one group ("none" = categories without a group). */
export function categoriesOfGroup(trends: Trends, groupKey: string, categories: Category[]): Series[] {
  if (groupKey === 'uncategorized') return trends.categories.filter((s) => s.key === 'uncategorized')
  const inGroup = new Set(categories.filter((c) => (groupKey === 'none' ? !c.group_id : c.group_id === groupKey)).map((c) => c.id))
  // Same hue for the whole group, so tell them apart by strength
  return trends.categories.filter((s) => inGroup.has(s.key)).map((s, i) => ({ ...s, opacity: Math.max(0.35, 1 - i * 0.18) }))
}

/** Average per finished month (the running month would pull it down). */
export function monthlyAverage(values: number[], months: TrendMonth[]): number {
  const finished = values.filter((_, i) => months[i].finished)
  return finished.length ? finished.reduce((a, b) => a + b, 0) / finished.length : 0
}
