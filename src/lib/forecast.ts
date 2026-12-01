// End-of-month forecast for the month I'm in:
//   left at the end ≈ money in so far + income still expected
//                     − spent so far − subscriptions still due − usual daily spending × days left
// "Usual daily spending" comes from the last 3 months, leaving out subscriptions
// (counted separately, on their due day) and big one-off payments (€150+), so one
// new phone doesn't make every day look expensive.
import { isSpending } from './dashboard'
import type { ExpectedStatus } from './expectedIncome'
import { toISODate } from './format'
import { expandSplits } from './splits'
import { shopKey, type Subscription } from './subscriptions'
import type { Category, Transaction } from './types'

const BIG_ONE_OFF = 150 // € — payments this big are left out of the daily pace
const MIN_HISTORY_DAYS = 14 // less history than this: use this month's own pace

export type UpcomingSubscription = { name: string; amount: number; date: string }

export type Forecast = {
  daysLeft: number // days after today until the month ends
  pending: number // expected income still to come
  pendingItems: ExpectedStatus[]
  upcoming: UpcomingSubscription[] // subscriptions not yet paid this month
  upcomingTotal: number
  dailyPace: number // usual everyday spending per day
  moreSpending: number // expected spending from tomorrow to the end of the month
  projectedSpending: number // spent so far + moreSpending
  projectedLeft: number // what should be left on the last day
  safePerDay: number // what I can spend per day from today on and still end at my goal (or at €0)
  keepForGoal: number // the part of income the savings goal sets aside
  line: (number | null)[] // spending running total per day: null before today, then the forecast
}

type Input = {
  today: Date
  monthRows: Transaction[] // this month so far
  historyRows: Transaction[] // the 3 months before this one
  categories: Category[]
  statuses: ExpectedStatus[] // expected income this month
  subscriptions: Subscription[]
  goal: number | null // savings goal as a fraction (0.2 = 20%)
  moneyIn: number // like Home: all money in this month
  income: number // real income this month (for the goal)
  spentSoFar: number // like Home: spending this month
}

const cents = (n: number) => Math.round(n * 100)

export function buildForecast(input: Input): Forecast {
  const { today, monthRows, historyRows, categories, statuses, subscriptions, goal, moneyIn, income, spentSoFar } = input
  const year = today.getFullYear()
  const month = today.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const todayDay = today.getDate()
  const daysLeft = daysInMonth - todayDay
  const monthStart = toISODate(new Date(year, month, 1))
  const monthEnd = toISODate(new Date(year, month, daysInMonth))
  const todayISO = toISODate(today)
  const byId = new Map(categories.map((c) => [c.id, c]))

  // Subscriptions not paid yet this month and due before it ends (a late one counts as due tomorrow)
  const tomorrow = toISODate(new Date(year, month, todayDay + 1))
  // Already paid this month? Also when I added it by hand (shop in the note, or
  // same category) at about the same price, or the bank names the shop differently.
  const paidThisMonth = (s: Subscription) =>
    monthRows.some(
      (t) =>
        t.direction === 'out' &&
        Math.abs(t.amount - s.amount) <= s.amount * 0.15 &&
        ((t.merchant && shopKey(t.merchant) === s.key) || (t.note && shopKey(t.note) === s.key) || (!!t.category_id && t.category_id === s.categoryId)),
    )
  const upcoming: UpcomingSubscription[] = subscriptions
    .filter((s) => s.last < monthStart && s.next <= monthEnd && daysLeft > 0 && !paidThisMonth(s))
    .map((s) => ({ name: s.name, amount: s.amount, date: s.next > todayISO ? s.next : tomorrow }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const upcomingCents = upcoming.reduce((sum, s) => sum + cents(s.amount), 0)

  // Usual daily spending, without subscriptions and big one-offs
  const subscriptionShops = new Set(subscriptions.map((s) => s.key))
  const everyday = (rows: Transaction[]) =>
    expandSplits(rows).filter(
      (t) => isSpending(t, byId) && t.amount < BIG_ONE_OFF && !(t.merchant && subscriptionShops.has(shopKey(t.merchant))),
    )
  const history = everyday(historyRows)
  const firstDay = historyRows.reduce((min, t) => (t.date < min ? t.date : min), monthStart)
  const historyDays = Math.round((new Date(`${monthStart}T12:00:00`).getTime() - new Date(`${firstDay}T12:00:00`).getTime()) / 86_400_000)
  const paceCents =
    historyDays >= MIN_HISTORY_DAYS
      ? history.reduce((sum, t) => sum + cents(t.amount), 0) / historyDays
      : everyday(monthRows).reduce((sum, t) => sum + cents(t.amount), 0) / todayDay

  const pendingItems = statuses.filter((s) => s.remaining > 0)
  const pendingCents = pendingItems.reduce((sum, s) => sum + cents(s.remaining), 0)
  const moreCents = Math.round(paceCents * daysLeft) + upcomingCents
  const spentCents = cents(spentSoFar)
  const projectedSpendingCents = spentCents + moreCents
  const projectedLeftCents = cents(moneyIn) + pendingCents - projectedSpendingCents

  // Safe to spend per day (today included): what's left after subscriptions and the goal
  const keepCents = goal ? Math.round((cents(income) + pendingCents) * goal) : 0
  const roomCents = cents(moneyIn) + pendingCents - keepCents - spentCents - upcomingCents
  const safeCents = Math.max(0, roomCents) / (daysLeft + 1)

  // The forecast line for the chart: from today's total to the end of the month
  const line: (number | null)[] = []
  for (let day = 1; day <= daysInMonth; day++) {
    if (day < todayDay) {
      line.push(null)
      continue
    }
    const date = toISODate(new Date(year, month, day))
    const subsCents = upcoming.filter((s) => s.date <= date).reduce((sum, s) => sum + cents(s.amount), 0)
    line.push((spentCents + Math.round(paceCents * (day - todayDay)) + subsCents) / 100)
  }

  return {
    daysLeft,
    pending: pendingCents / 100,
    pendingItems,
    upcoming,
    upcomingTotal: upcomingCents / 100,
    dailyPace: paceCents / 100,
    moreSpending: moreCents / 100,
    projectedSpending: projectedSpendingCents / 100,
    projectedLeft: projectedLeftCents / 100,
    safePerDay: Math.floor(safeCents) / 100,
    keepForGoal: keepCents / 100,
    line,
  }
}
