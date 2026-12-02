// Insights: short, specific notes about my money, worked out from my own history.
// Each check only produces a note when there's something worth saying (thresholds
// below), so the list stays short and meaningful.
import { budgetStatuses, spendingEntries } from './budgets'
import { formatMoney, toISODate } from './format'
import { fromISODate } from './period'
import { maskPercent } from './privacy'
import { originalId } from './splits'
import type { Subscription } from './subscriptions'
import type { Budget, Category, Group, Transaction } from './types'

export type InsightTone = 'good' | 'warn' | 'neutral'

export type Insight = {
  id: string
  tone: InsightTone
  icon: 'up' | 'down' | 'budget' | 'shop' | 'purchase' | 'repeat' | 'savings' | 'unsorted' | 'weekday' | 'calm' | 'recap'
  title: string
  body: string
  entries?: Transaction[] // tap to see the payments behind it
  href?: string // or go somewhere
}

type Input = {
  transactions: Transaction[] // the last few months at least (up to today)
  categories: Category[]
  groups: Group[]
  budgets: Budget[]
  goal: number | null // savings goal as a fraction, e.g. 0.2
  subscriptions: Subscription[]
  /**
   * The month to look at, given as its last day to consider: today for the current
   * month, or the last day of a finished month (then the notes speak in the past).
   */
  today?: Date
  current?: boolean // false for a finished month
}

const cents = (list: Transaction[]) => list.reduce((sum, t) => sum + Math.round(t.amount * 100), 0) / 100
const pct = (fraction: number) => maskPercent(`${Math.round(Math.abs(fraction) * 100)}%`)
const monthKey = (iso: string) => iso.slice(0, 7) // "2026-11"
const dayOfMonth = (iso: string) => Number(iso.slice(8, 10))

export function buildInsights({ transactions, categories, groups, budgets, goal, subscriptions, today = new Date(), current = true }: Input): Insight[] {
  const todayIso = toISODate(today)
  const thisMonth = monthKey(todayIso)
  const day = dayOfMonth(todayIso) // how far into the month we are
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  const byId = new Map(categories.map((c) => [c.id, c]))
  // Wording: "so far this month" for the current month, "in November" for a finished one
  const monthWord = current ? 'this month' : `in ${today.toLocaleDateString('en-GB', { month: 'long' })}`
  const soFar = current ? ' so far' : ''
  const byThisPoint = current ? 'by this point in a usual month' : 'in a usual month'

  const spending = spendingEntries(transactions, categories) // money out, split parts on their own
  const nowSpending = spending.filter((t) => monthKey(t.date) === thisMonth)
  const previousMonths = [1, 2, 3].map((back) => monthKey(toISODate(new Date(today.getFullYear(), today.getMonth() - back, 1))))
  const income = (month: string) =>
    cents(transactions.filter((t) => t.direction === 'in' && monthKey(t.date) === month && byId.get(t.category_id ?? '')?.type === 'income'))

  const out: Insight[] = []

  // 1. Categories clearly above / below my usual by this point of the month
  const trends: { insight: Insight; size: number }[] = []
  for (const c of categories.filter((c) => c.type === 'expense')) {
    const now = cents(nowSpending.filter((t) => t.category_id === c.id))
    const usual =
      previousMonths
        .map((m) => cents(spending.filter((t) => t.category_id === c.id && monthKey(t.date) === m && dayOfMonth(t.date) <= day)))
        .reduce((a, b) => a + b, 0) / previousMonths.length
    const entries = nowSpending.filter((t) => t.category_id === c.id)
    if (usual >= 10 && now >= usual * 1.4 && now - usual >= 15) {
      trends.push({
        size: now - usual,
        insight: {
          id: `up-${c.id}`, tone: 'warn', icon: 'up', entries,
          title: `${c.name} is up ${pct(now / usual - 1)}`,
          body: `${formatMoney(now)}${soFar}, against about ${formatMoney(usual)} ${byThisPoint}.`,
        },
      })
    } else if (usual >= 20 && now <= usual * 0.6 && day >= 7) {
      trends.push({
        size: usual - now,
        insight: {
          id: `down-${c.id}`, tone: 'good', icon: 'down', entries,
          title: now === 0 ? `No ${c.name}${soFar} ${monthWord}` : `${c.name} is down ${pct(1 - now / usual)}`,
          body:
            now === 0
              ? `Usually about ${formatMoney(usual)} ${current ? 'by this point in the month' : 'a month'}.`
              : `${formatMoney(now)}${soFar}, against about ${formatMoney(usual)} ${byThisPoint}.`,
        },
      })
    }
  }
  const ups = trends.filter((t) => t.insight.tone === 'warn').sort((a, b) => b.size - a.size).slice(0, 3)
  const downs = trends.filter((t) => t.insight.tone === 'good').sort((a, b) => b.size - a.size).slice(0, 2)
  out.push(...[...ups, ...downs].map((t) => t.insight))

  // 2. Budgets heading over the limit at the current pace (once there's enough of the month to judge)
  if (day >= 5) {
    for (const s of budgetStatuses(budgets, nowSpending, categories, groups)) {
      const projected = (s.spent / day) * daysInMonth
      if (s.state === 'over') {
        out.push({ id: `budget-${s.budget.id}`, tone: 'warn', icon: 'budget', entries: s.entries, title: `${s.name} is over budget`, body: `${formatMoney(s.spent)} spent of ${formatMoney(s.budget.amount)} ${monthWord}.` })
      } else if (current && projected > s.budget.amount * 1.05) {
        out.push({
          id: `pace-${s.budget.id}`, tone: 'warn', icon: 'budget', entries: s.entries,
          title: `${s.name} may run over`,
          body: `At this pace it ends the month at about ${formatMoney(projected)}, against a budget of ${formatMoney(s.budget.amount)}.`,
        })
      }
    }
  }

  // 3. Savings so far against my goal
  const incomeNow = income(thisMonth)
  if (goal !== null && incomeNow > 0) {
    const inNow = cents(transactions.filter((t) => t.direction === 'in' && monthKey(t.date) === thisMonth && !['transfer', 'held'].includes(byId.get(t.category_id ?? '')?.type ?? '')))
    const rate = (inNow - cents(nowSpending)) / incomeNow
    out.push(
      rate >= goal
        ? current
          ? { id: 'savings', tone: 'good', icon: 'savings', title: `On track: ${pct(rate)} saved`, body: `Above your goal of ${pct(goal)}. Keep it up for the rest of the month.` }
          : { id: 'savings', tone: 'good', icon: 'savings', title: `Goal reached: ${pct(rate)} saved`, body: `Above your goal of ${pct(goal)} ${monthWord}.` }
        : current
          ? { id: 'savings', tone: 'warn', icon: 'savings', title: `${pct(rate)} saved so far`, body: `Your goal is ${pct(goal)}. Spending ${formatMoney((rate - goal) * -incomeNow)} less this month would get you there.` }
          : { id: 'savings', tone: 'warn', icon: 'savings', title: `${pct(rate)} saved ${monthWord}`, body: `Below your goal of ${pct(goal)}, by ${formatMoney((rate - goal) * -incomeNow)}.` },
    )
  }

  // 4. Subscriptions: what they cost, and anything due in the next 3 days
  if (current && subscriptions.length) {
    const total = subscriptions.reduce((sum, s) => sum + s.amount, 0)
    const usualIncome = previousMonths.map(income).reduce((a, b) => a + b, 0) / previousMonths.length
    const soon = subscriptions.filter((s) => (fromISODate(s.next).getTime() - fromISODate(todayIso).getTime()) / 86_400_000 <= 3)
    out.push({
      id: 'subscriptions', tone: 'neutral', icon: 'repeat', href: '#/plan',
      title: `Subscriptions: ${formatMoney(total)} a month`,
      body:
        (usualIncome > 0 ? `That's ${pct(total / usualIncome)} of a usual month's income. ` : '') +
        (soon.length ? `Due soon: ${soon.map((s) => `${s.name} (${formatMoney(s.amount)})`).join(', ')}.` : `${subscriptions.length} found.`),
    })
  }

  // 5. Top shop and biggest purchase this month. A split payment (e.g. one Amazon
  // order in three parts) counts as ONE visit / ONE purchase here.
  const payments = new Map<string, Transaction[]>() // original transaction id -> its spending parts
  for (const t of nowSpending) payments.set(originalId(t.id), [...(payments.get(originalId(t.id)) ?? []), t])
  const visits = [...payments.values()].map((parts) => ({ parts, total: cents(parts), first: parts[0] }))

  const shops = new Map<string, typeof visits>()
  for (const v of visits) if (v.first.merchant) shops.set(v.first.merchant, [...(shops.get(v.first.merchant) ?? []), v])
  // Top shop among the ones visited at least twice (one big purchase is covered below)
  const topShop = [...shops.entries()]
    .filter(([, list]) => list.length >= 2)
    .sort((a, b) => b[1].reduce((sum, v) => sum + v.total, 0) - a[1].reduce((sum, v) => sum + v.total, 0))[0]
  if (topShop) {
    const [name, list] = topShop
    out.push({
      id: 'shop', tone: 'neutral', icon: 'shop', entries: list.flatMap((v) => v.parts),
      title: `Top shop: ${name}`,
      body: `${formatMoney(list.reduce((sum, v) => sum + v.total, 0))} over ${list.length} visits ${monthWord}.`,
    })
  }
  const biggest = [...visits].sort((a, b) => b.total - a.total)[0]
  if (biggest && biggest.total >= 20) {
    const when = fromISODate(biggest.first.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    const what = biggest.parts.length > 1 ? biggest.first.merchant : biggest.first.note || biggest.first.merchant
    out.push({
      id: 'biggest', tone: 'neutral', icon: 'purchase', entries: biggest.parts,
      title: `Biggest purchase: ${formatMoney(biggest.total)}`,
      body: `${what || 'A payment'} on ${when}${biggest.parts.length > 1 ? `, split into ${biggest.parts.length} parts` : ''}.`,
    })
  }

  // 6. Days without spending this month
  const spendDays = new Set(nowSpending.map((t) => t.date))
  const calmDays = day - spendDays.size
  if (day >= 7 && calmDays >= 3) {
    out.push({ id: 'calm', tone: 'good', icon: 'calm', title: `${calmDays} days without spending`, body: current ? `Out of ${day} days so far this month.` : `Out of ${day} days ${monthWord}.` })
  }

  // 7. The weekday I spend most on (last 3 months, needs enough data)
  const recent = spending.filter((t) => previousMonths.includes(monthKey(t.date)) || monthKey(t.date) === thisMonth)
  if (recent.length >= 30) {
    const totals = Array.from({ length: 7 }, () => 0)
    for (const t of recent) totals[fromISODate(t.date).getDay()] += t.amount
    const best = totals.indexOf(Math.max(...totals))
    const name = new Date(2026, 10, 1 + best).toLocaleDateString('en-GB', { weekday: 'long' }) // 1 Nov 2026 was a Sunday (day 0)
    const share = totals[best] / totals.reduce((a, b) => a + b, 0)
    if (share >= 0.2) out.push({ id: 'weekday', tone: 'neutral', icon: 'weekday', title: `${name}s are your big spending day`, body: `${pct(share)} of your spending in the last few months happened on a ${name}.` })
  }

  // 8. Payments not sorted yet
  const unsorted = nowSpending.filter((t) => !t.category_id)
  if (unsorted.length) {
    out.push({
      id: 'unsorted', tone: 'neutral', icon: 'unsorted', entries: unsorted,
      title: `${unsorted.length} ${unsorted.length === 1 ? 'payment' : 'payments'} to sort`,
      body: `${formatMoney(cents(unsorted))} ${monthWord} has no category yet, so it's missing from your groups and budgets.`,
    })
  }

  // 9. A month in one line: last month (useful early in a month), or the month itself once it's over
  const last = current ? previousMonths[0] : thisMonth
  const lastOut = cents(spending.filter((t) => monthKey(t.date) === last))
  const lastIn = cents(transactions.filter((t) => t.direction === 'in' && monthKey(t.date) === last && !['transfer', 'held'].includes(byId.get(t.category_id ?? '')?.type ?? '')))
  if (lastOut > 0 || lastIn > 0) {
    const lastIncome = income(last)
    const name = fromISODate(`${last}-01`).toLocaleDateString('en-GB', { month: 'long' })
    out.push({
      id: 'recap', tone: 'neutral', icon: 'recap',
      title: `${name} in one line`,
      body: `${formatMoney(lastIn)} in, ${formatMoney(lastOut)} out` + (lastIncome > 0 ? `, ${pct((lastIn - lastOut) / lastIncome)} of income ${lastIn >= lastOut ? 'saved' : 'overspent'}.` : '.'),
    })
  }

  return out
}
