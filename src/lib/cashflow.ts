// Cash flow for one period: where money came from (left) and where it went (right),
// for the "Cash flow" diagram. Left: income by category (plus income still expected
// this month, and "From savings" when I spent more than came in). Right: my spending
// groups, then what's left/saved. Both sides always add up to the same total.
import type { GroupPart } from './dashboard'
import type { ExpectedStatus } from './expectedIncome'
import { expandSplits } from './splits'
import type { Category, Transaction } from './types'

export type FlowNode = {
  key: string
  name: string
  amount: number
  colour: string
  kind: 'income' | 'expected' | 'savings' | 'group' | 'left'
}

export type CashFlow = { sources: FlowNode[]; targets: FlowNode[]; total: number }

const MAX_SOURCES = 4 // the smaller ones are added up as "Other money in"

export function buildCashFlow(input: {
  rows: Transaction[] // the period's transactions
  categories: Category[]
  groups: GroupPart[] // from the dashboard (spending per group)
  pending: ExpectedStatus[] // income still expected (the month I'm in only)
  current: boolean // "Left" for a running period, "Saved" for a finished one
}): CashFlow {
  const { rows, categories, groups, pending, current } = input
  const byId = new Map(categories.map((c) => [c.id, c]))

  // Money in, by category (savings transfers and money held for others don't count, like on Home)
  const perSource = new Map<string, number>()
  for (const t of expandSplits(rows)) {
    if (t.direction !== 'in') continue
    const category = t.category_id ? byId.get(t.category_id) : undefined
    if (category?.type === 'transfer' || category?.type === 'held') continue
    const name = category?.name ?? 'Not sorted yet'
    perSource.set(name, (perSource.get(name) ?? 0) + Math.round(t.amount * 100))
  }
  const sorted = [...perSource.entries()].sort((a, b) => b[1] - a[1])
  const sources: FlowNode[] = sorted.slice(0, MAX_SOURCES).map(([name, c]) => ({
    key: `in-${name}`,
    name,
    amount: c / 100,
    colour: 'var(--color-positive)',
    kind: 'income',
  }))
  const restCents = sorted.slice(MAX_SOURCES).reduce((sum, [, c]) => sum + c, 0)
  if (restCents > 0) sources.push({ key: 'in-other', name: 'Other money in', amount: restCents / 100, colour: 'var(--color-positive)', kind: 'income' })
  for (const s of pending) {
    if (s.remaining > 0) {
      sources.push({ key: `expected-${s.entry.id}`, name: `${s.entry.name} (expected)`, amount: s.remaining, colour: 'var(--color-positive)', kind: 'expected' })
    }
  }

  const inCents = sources.reduce((sum, s) => sum + Math.round(s.amount * 100), 0)
  const outCents = groups.reduce((sum, g) => sum + Math.round(g.amount * 100), 0)
  const targets: FlowNode[] = groups.map((g) => ({ key: g.key, name: g.name, amount: g.amount, colour: g.colour, kind: 'group' }))

  if (inCents > outCents) {
    targets.push({ key: 'left', name: current ? 'Left' : 'Saved', amount: (inCents - outCents) / 100, colour: 'var(--color-fg)', kind: 'left' })
  } else if (outCents > inCents) {
    sources.push({ key: 'savings', name: 'From savings', amount: (outCents - inCents) / 100, colour: 'var(--color-cat-4)', kind: 'savings' })
  }
  return { sources, targets, total: Math.max(inCents, outCents) / 100 }
}
