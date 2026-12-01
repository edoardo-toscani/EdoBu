// Savings goals (see 0010_goals_and_alerts.sql): a target, an optional "by" month,
// and what's saved so far = already saved at the start
//                         + money sorted into the linked savings category since then
//                           (money out to savings adds, money back from savings takes away)
//                         + money added or taken out by hand.
import { useEffect, useState } from 'react'
import { fetchRange } from './data'
import { toISODate } from './format'
import { expandSplits } from './splits'
import { supabase } from './supabase'
import type { Transaction } from './types'

export type Contribution = { id: string; goal_id: string; amount: number; date: string; note: string | null }

export type SavingsGoal = {
  id: string
  name: string
  target: number
  target_date: string | null // "YYYY-MM-01": reach it by the end of that month
  start_date: string
  starting_amount: number
  category_id: string | null
  done: boolean
  contributions: Contribution[]
}

export type GoalFields = Pick<SavingsGoal, 'name' | 'target' | 'target_date' | 'starting_amount' | 'category_id'>

// --- Loading and saving -------------------------------------------------------

export async function fetchGoals(): Promise<SavingsGoal[]> {
  const { data, error } = await supabase
    .from('savings_goals')
    .select('id, name, target, target_date, start_date, starting_amount, category_id, done, goal_contributions(id, goal_id, amount, date, note)')
    .order('created_at')
  if (error) throw new Error(error.message)
  return (data as Record<string, unknown>[]).map((g) => {
    const { goal_contributions, ...rest } = g
    return {
      ...rest,
      target: Number(g.target),
      starting_amount: Number(g.starting_amount),
      contributions: ((goal_contributions ?? []) as Contribution[]).map((c) => ({ ...c, amount: Number(c.amount) })),
    } as SavingsGoal
  })
}

const problemText = (error: { message: string } | null) => (error ? `${error.message}. Check your connection and try again.` : '')

/** New goal (id null) or changes to one. Returns an error sentence, or ''. */
export async function saveGoal(id: string | null, fields: GoalFields): Promise<string> {
  const { error } = id ? await supabase.from('savings_goals').update(fields).eq('id', id) : await supabase.from('savings_goals').insert(fields)
  return problemText(error)
}

export async function setGoalDone(id: string, done: boolean): Promise<string> {
  const { error } = await supabase.from('savings_goals').update({ done }).eq('id', id)
  return problemText(error)
}

export async function deleteGoal(id: string): Promise<string> {
  const { error } = await supabase.from('savings_goals').delete().eq('id', id)
  return problemText(error)
}

/** Money added (positive) or taken out (negative) by hand. */
export async function addContribution(goalId: string, amount: number, note: string | null): Promise<string> {
  const { error } = await supabase.from('goal_contributions').insert({ goal_id: goalId, amount, note, date: toISODate(new Date()) })
  return problemText(error)
}

export async function deleteContribution(id: string): Promise<string> {
  const { error } = await supabase.from('goal_contributions').delete().eq('id', id)
  return problemText(error)
}

/**
 * Goals plus the payments in their linked categories since the earliest start
 * (reloaded when `version` goes up). null while loading.
 */
export function useGoals(version: number) {
  const [goals, setGoals] = useState<SavingsGoal[] | null>(null)
  const [linked, setLinked] = useState<Transaction[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    fetchGoals()
      .then(async (list) => {
        const starts = list.filter((g) => g.category_id).map((g) => g.start_date)
        const rows = starts.length ? await fetchRange(starts.sort()[0], toISODate(new Date(Date.now() + 86_400_000))) : []
        if (cancelled) return
        setGoals(list)
        setLinked(rows)
        setError('')
      })
      .catch((e: Error) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
  }, [version])
  return { goals, linked, error }
}

// --- How a goal is doing --------------------------------------------------------

export type GoalStatus = 'reached' | 'ahead' | 'on-track' | 'behind' | 'no-date' | 'late'

export type GoalProgress = {
  saved: number
  remaining: number // 0 when reached
  share: number // 0..1
  monthsLeft: number | null // months to save in, this one included (null = no deadline)
  perMonth: number | null // to put aside each month to make it in time
  status: GoalStatus
  gap: number // how far behind (or ahead) of an even pace, in €
  pacePerMonth: number | null // what I've actually been saving per month since the start
  projected: Date | null // when I'd reach it at that pace
  history: { key: string; date: string; amount: number; label: string; contributionId?: string; transaction?: Transaction }[]
}

const cents = (n: number) => Math.round(n * 100)
const monthIndex = (d: Date) => d.getFullYear() * 12 + d.getMonth()

export function goalProgress(goal: SavingsGoal, linkedRows: Transaction[], today = new Date()): GoalProgress {
  // Money moved to (or back from) the linked savings category since the start
  const linked = goal.category_id
    ? expandSplits(linkedRows).filter((t) => t.category_id === goal.category_id && t.date >= goal.start_date)
    : []
  const history: GoalProgress['history'] = [
    ...linked.map((t) => ({
      key: `t-${t.id}`,
      date: t.date,
      amount: t.direction === 'out' ? t.amount : -t.amount,
      label: t.merchant ?? t.note ?? 'Savings',
      transaction: t,
    })),
    ...goal.contributions.map((c) => ({ key: `c-${c.id}`, date: c.date, amount: c.amount, label: c.note ?? (c.amount > 0 ? 'Added by hand' : 'Taken out'), contributionId: c.id })),
  ].sort((a, b) => b.date.localeCompare(a.date))

  const savedCents = cents(goal.starting_amount) + history.reduce((sum, h) => sum + cents(h.amount), 0)
  const saved = savedCents / 100
  const remaining = Math.max(0, cents(goal.target) - savedCents) / 100
  const share = Math.max(0, Math.min(1, saved / goal.target))

  // Actual pace since the start (only once there's a month of history)
  const start = new Date(`${goal.start_date}T00:00:00`)
  const monthsSinceStart = (today.getTime() - start.getTime()) / (30.44 * 86_400_000)
  const added = saved - goal.starting_amount
  const pacePerMonth = monthsSinceStart >= 1 ? added / monthsSinceStart : null
  const projected =
    pacePerMonth && pacePerMonth > 0 && remaining > 0 ? new Date(today.getTime() + (remaining / pacePerMonth) * 30.44 * 86_400_000) : null

  if (remaining === 0) {
    return { saved, remaining, share, monthsLeft: 0, perMonth: 0, status: 'reached', gap: 0, pacePerMonth, projected: null, history }
  }
  if (!goal.target_date) {
    return { saved, remaining, share, monthsLeft: null, perMonth: null, status: 'no-date', gap: 0, pacePerMonth, projected, history }
  }

  const deadline = new Date(`${goal.target_date}T00:00:00`)
  const monthsLeft = monthIndex(deadline) - monthIndex(today) + 1 // this month counts
  if (monthsLeft <= 0) {
    return { saved, remaining, share, monthsLeft: 0, perMonth: remaining, status: 'late', gap: remaining, pacePerMonth, projected, history }
  }
  const perMonth = remaining / monthsLeft

  // Where an even pace from the start would have me by now
  const end = new Date(deadline.getFullYear(), deadline.getMonth() + 1, 0).getTime()
  const elapsed = Math.max(0, Math.min(1, (today.getTime() - start.getTime()) / Math.max(1, end - start.getTime())))
  const expectedNow = goal.starting_amount + (goal.target - goal.starting_amount) * elapsed
  const gap = Math.round((saved - expectedNow) * 100) / 100
  const slack = goal.target * 0.03 // within 3% of the target counts as on track
  const status: GoalStatus = gap < -slack ? 'behind' : gap > slack ? 'ahead' : 'on-track'
  return { saved, remaining, share, monthsLeft, perMonth, status, gap, pacePerMonth, projected, history }
}
