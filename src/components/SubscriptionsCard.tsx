// Plan -> Subscriptions: payments that repeat every month at a steady amount, found
// automatically. Shows the monthly total and when each is next due. Tap one to see its
// payments, or to say "Not a subscription" (it's then hidden on every device).
import { useEffect, useState } from 'react'
import { useRangeTransactions } from '../lib/data'
import { formatMoney, toISODate } from '../lib/format'
import { fromISODate } from '../lib/period'
import { ArrowTrendingDownIcon, ArrowTrendingUpIcon, SparklesIcon } from '@heroicons/react/24/outline'
import {
  detectSubscriptions,
  dismissAlert,
  fetchHiddenSubscriptions,
  hideSubscription,
  subscriptionAlerts,
  unhideSubscription,
  useDismissedAlerts,
  type Subscription,
} from '../lib/subscriptions'
import type { Category, Transaction } from '../lib/types'
import CategoryBadge from './CategoryBadge'
import DrillSheet from './DrillSheet'
import ErrorText from './ErrorText'
import { SkeletonRows } from './Skeleton'
import { haptic, rowButton, secondaryButton } from './ui'

type Props = { categories: Category[]; version: number; onOpen: (t: Transaction) => void; onChanged: (message: string) => void }

/** "Due today", "Due tomorrow", "Due in 3 days", or "Expected 23 Dec" */
function dueText(next: string): { text: string; soon: boolean } {
  const today = fromISODate(toISODate(new Date()))
  const days = Math.round((fromISODate(next).getTime() - today.getTime()) / 86_400_000)
  if (days < 0) return { text: 'Due any day', soon: true }
  if (days === 0) return { text: 'Due today', soon: true }
  if (days === 1) return { text: 'Due tomorrow', soon: true }
  if (days <= 7) return { text: `Due in ${days} days`, soon: true }
  return { text: `Expected ${fromISODate(next).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`, soon: false }
}

const monthName = (iso: string) => fromISODate(iso).toLocaleDateString('en-GB', { month: 'long' })

function SubscriptionsCard({ categories, version, onOpen, onChanged }: Props) {
  // The last 13 months of history is enough to spot monthly payments (worked out once)
  const [range] = useState(() => {
    const from = new Date()
    from.setMonth(from.getMonth() - 13)
    const until = new Date()
    until.setDate(until.getDate() + 1)
    return { start: toISODate(from), end: toISODate(until) }
  })
  const { rows, error } = useRangeTransactions(range.start, range.end, version)

  const [hidden, setHidden] = useState<string[] | null>(null)
  useEffect(() => {
    fetchHiddenSubscriptions()
      .then(setHidden)
      .catch(() => setHidden([]))
  }, [version])

  const [open, setOpen] = useState<Subscription | null>(null)
  const [showHidden, setShowHidden] = useState(false)
  const [hideError, setHideError] = useState('')
  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const subs = rows && hidden ? detectSubscriptions(rows, hidden) : null
  const total = (subs ?? []).reduce((sum, s) => sum + Math.round(s.amount * 100), 0) / 100
  const dismissed = useDismissedAlerts(version)
  const alerts = subs && dismissed ? subscriptionAlerts(subs, dismissed) : []

  async function gotIt(id: string) {
    const problem = await dismissAlert(id, dismissed ?? [])
    if (problem) return setHideError(problem)
    haptic()
    onChanged('Got it')
  }

  async function restore(key: string) {
    const problem = await unhideSubscription(key, hidden ?? [])
    if (problem) return setHideError(problem)
    haptic()
    onChanged('Shown again')
  }

  async function notASubscription(s: Subscription) {
    const problem = await hideSubscription(s.key, hidden ?? [])
    if (problem) return setHideError(problem)
    haptic()
    setOpen(null)
    onChanged(`${s.name} hidden`)
  }

  return (
    <section className="card flex flex-col gap-3 p-[18px]">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Subscriptions</h2>
          <p className="text-[13px] text-muted">Found from payments that repeat every month</p>
        </div>
        {subs && subs.length > 0 && (
          <p className="text-right">
            <span className="block text-lg font-bold tracking-tight">{formatMoney(total)}</span>
            <span className="text-[11px] text-muted">a month</span>
          </p>
        )}
      </div>

      {error && <ErrorText>Couldn't load your history: {error}.</ErrorText>}
      {!subs && !error && <SkeletonRows count={2} />}
      {subs && subs.length === 0 && (
        <p className="text-muted">No subscriptions found. They appear here after three monthly payments.</p>
      )}

      {/* Price changes and new subscriptions, until I tap "Got it" */}
      {alerts.length > 0 && (
        <ul className="flex flex-col gap-2">
          {alerts.map((a) => {
            const Icon = a.kind === 'price-up' ? ArrowTrendingUpIcon : a.kind === 'price-down' ? ArrowTrendingDownIcon : SparklesIcon
            const colour = a.kind === 'price-up' ? 'var(--color-cat-4)' : a.kind === 'price-down' ? 'var(--color-positive)' : 'var(--color-accent)'
            return (
              <li
                key={a.id}
                className="flex items-start gap-3 rounded-[14px] p-3"
                style={{ background: `color-mix(in srgb, ${colour} 12%, transparent)` }}
              >
                <Icon className="mt-0.5 size-5 shrink-0" style={{ color: colour }} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{a.title}</span>
                  <span className="block text-[13px] text-muted">{a.body}</span>
                </span>
                <button onClick={() => gotIt(a.id)} className={`${secondaryButton} px-3! py-1.5! text-[13px]`}>
                  Got it
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {subs && subs.length > 0 && (
        <ul className="-my-1 divide-y divide-line">
          {subs.map((s) => {
            const due = dueText(s.next)
            const category = s.categoryId ? categoryById.get(s.categoryId) : undefined
            return (
              <li key={s.key}>
                <button onClick={() => setOpen(s)} className={`${rowButton} grid! grid-cols-[auto_1fr_auto]`}>
                  <CategoryBadge category={category} size={36} icon={category ? undefined : 'repeat'} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{s.name}</span>
                    <span className={`block text-xs ${due.soon ? 'font-medium text-accent' : 'text-muted'}`}>
                      {due.text} · since {monthName(s.since)}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="money block text-sm font-semibold">{formatMoney(s.amount)}</span>
                    {s.previousAmount !== undefined && (
                      <span className="money block text-[11px] text-muted line-through">{formatMoney(s.previousAmount)}</span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {/* Ones I said aren't subscriptions: can be brought back */}
      {hidden && hidden.length > 0 && (
        <div className="border-t border-line pt-3">
          <button
            onClick={() => setShowHidden(!showHidden)}
            aria-expanded={showHidden}
            className="press rounded text-[13px] font-medium text-muted"
          >
            {showHidden ? 'Hide this list' : `Hidden (${hidden.length})`}
          </button>
          {showHidden && (
            <ul className="mt-2 flex flex-col gap-2">
              {hidden.map((key) => (
                <li key={key} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate capitalize">{key}</span>
                  <button onClick={() => restore(key)} className={secondaryButton}>
                    Show again
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hideError && !open && <ErrorText>{hideError}</ErrorText>}
        </div>
      )}

      {open && (
        <DrillSheet
          title={open.name}
          subtitle="Paid so far"
          entries={open.payments}
          categories={categories}
          onOpen={(t) => {
            setOpen(null)
            onOpen(t)
          }}
          onClose={() => setOpen(null)}
          extra={
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted">
                About {formatMoney(open.amount)} every month · next expected{' '}
                {fromISODate(open.next).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.
              </p>
              <button onClick={() => notASubscription(open)} className={`self-start ${secondaryButton}`}>
                Not a subscription
              </button>
              {hideError && <ErrorText>{hideError}</ErrorText>}
            </div>
          }
        />
      )}
    </section>
  )
}

export default SubscriptionsCard
