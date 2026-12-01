// Insights tab: short notes about this month, worked out from my own history.
// Amber = worth a look, green = good news, blue = good to know. Tap a note to see
// the payments behind it (or to go to the right screen).
import { useEffect, useState, type ComponentType, type SVGProps } from 'react'
import {
  ArrowPathIcon,
  ChevronLeftIcon,
  ArrowTrendingDownIcon,
  ArrowTrendingUpIcon,
  BanknotesIcon,
  BuildingStorefrontIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  ChevronRightIcon,
  ExclamationTriangleIcon,
  ShoppingBagIcon,
  SparklesIcon,
  TagIcon,
} from '@heroicons/react/24/outline'
import DrillSheet from '../components/DrillSheet'
import MonthReview from '../components/MonthReview'
import ErrorText from '../components/ErrorText'
import ScreenHeader from '../components/ScreenHeader'
import { SkeletonRows } from '../components/Skeleton'
import { focusRing, rowButton } from '../components/ui'
import { useBudgets } from '../lib/budgets'
import { useRangeTransactions } from '../lib/data'
import { monthLabel, toISODate } from '../lib/format'
import { buildInsights, type Insight, type InsightTone } from '../lib/insights'
import { originalId } from '../lib/splits'
import { detectSubscriptions, fetchHiddenSubscriptions } from '../lib/subscriptions'
import type { Category, Group, Transaction } from '../lib/types'

type Props = { categories: Category[]; groups: Group[]; version: number; onOpen: (t: Transaction) => void }

const ICONS: Record<Insight['icon'], ComponentType<SVGProps<SVGSVGElement>>> = {
  up: ArrowTrendingUpIcon,
  down: ArrowTrendingDownIcon,
  budget: ExclamationTriangleIcon,
  shop: BuildingStorefrontIcon,
  purchase: ShoppingBagIcon,
  repeat: ArrowPathIcon,
  savings: BanknotesIcon,
  unsorted: TagIcon,
  weekday: CalendarDaysIcon,
  calm: SparklesIcon,
  recap: ChartBarIcon,
}

const TONE_COLOUR: Record<InsightTone, string> = {
  warn: 'var(--color-cat-4)', // amber
  good: 'var(--color-positive)',
  neutral: 'var(--color-accent)',
}

function Insights({ categories, groups, version, onOpen }: Props) {
  // A year of history: enough for "usual" amounts, weekdays and subscriptions (worked out once)
  const [range] = useState(() => {
    const from = new Date()
    from.setMonth(from.getMonth() - 13)
    const until = new Date()
    until.setDate(until.getDate() + 1)
    return { start: toISODate(from), end: toISODate(until), now: new Date() }
  })
  // Which month to look at: 0 = this month, 1 = last month, … (up to 9 back, so there's history to compare with)
  const [back, setBack] = useState(0)
  const MAX_BACK = 9
  const current = back === 0
  const month = { year: range.now.getFullYear(), month: range.now.getMonth() - back }
  const shown = new Date(month.year, month.month, 1)
  const monthName = monthLabel({ year: shown.getFullYear(), month: shown.getMonth() })
  // For a finished month, look at it as of its last day
  const asOf = current ? range.now : new Date(shown.getFullYear(), shown.getMonth() + 1, 0)
  const { rows, error } = useRangeTransactions(range.start, range.end, version)
  const { budgets, goal } = useBudgets(version)
  const [hidden, setHidden] = useState<string[] | null>(null)
  useEffect(() => {
    fetchHiddenSubscriptions()
      .then(setHidden)
      .catch(() => setHidden([]))
  }, [version])

  const [open, setOpen] = useState<Insight | null>(null)
  const [reviewing, setReviewing] = useState(false) // Month in Review open
  const ready = rows && budgets && hidden
  const insights = ready
    ? buildInsights({
        transactions: rows,
        categories,
        groups,
        budgets,
        goal,
        subscriptions: detectSubscriptions(rows, hidden),
        today: asOf,
        current,
      })
    : null
  const byId = new Map((rows ?? []).map((t) => [t.id, t]))
  const arrowClass = `press grid size-10 place-items-center rounded-xl bg-raised text-accent disabled:text-muted/30 ${focusRing}`

  return (
    <div className="flex flex-col gap-[14px]">
      <ScreenHeader
        title="Insights"
        action={
          <div className="flex gap-1">
            <button onClick={() => setBack(back + 1)} disabled={back >= MAX_BACK} aria-label="Previous month" className={arrowClass}>
              <ChevronLeftIcon className="size-5" aria-hidden="true" />
            </button>
            <button onClick={() => setBack(back - 1)} disabled={current} aria-label="Next month" className={arrowClass}>
              <ChevronRightIcon className="size-5" aria-hidden="true" />
            </button>
          </div>
        }
      />
      <p className="-mt-1 text-[13px] text-muted" aria-live="polite">
        <span className="font-semibold text-fg">{monthName}</span>
        {current ? ' so far' : ''}, compared with the months before.
      </p>
      {!current && (
        <button onClick={() => setReviewing(true)} className={`press hero-card flex items-center gap-3 px-4 py-3 text-left ${focusRing}`}>
          <SparklesIcon className="size-5 shrink-0" aria-hidden="true" />
          <span className="flex-1 text-[15px] font-semibold">{monthName} in review</span>
          <ChevronRightIcon className="size-4 shrink-0 text-white/70" aria-hidden="true" />
        </button>
      )}
      {reviewing && (
        <MonthReview
          year={shown.getFullYear()}
          month={shown.getMonth()}
          categories={categories}
          groups={groups}
          version={version}
          onClose={() => setReviewing(false)}
        />
      )}

      {/* Month by month, as charts */}
      <a href="#/trends" className={`card flex items-center gap-3 px-4 py-3 ${focusRing}`}>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
          <ChartBarIcon className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">Trends</span>
          <span className="block text-[13px] text-muted">Spending month by month, per group and category</span>
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-muted" aria-hidden="true" />
      </a>

      {error && <ErrorText>Couldn't load your history: {error}. Check your connection and reload the page.</ErrorText>}
      {!insights && !error && (
        <div className="card p-[18px]">
          <SkeletonRows count={5} />
        </div>
      )}

      {insights && (
        <ul className="flex flex-col gap-2.5">
          {insights.map((insight) => {
            const Icon = ICONS[insight.icon]
            const colour = TONE_COLOUR[insight.tone]
            const tappable = !!insight.entries?.length || !!insight.href
            const content = (
              <>
                <span
                  className="grid size-10 shrink-0 place-items-center self-start rounded-xl"
                  style={{ color: colour, background: `color-mix(in srgb, ${colour} 16%, transparent)` }}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{insight.title}</span>
                  <span className="mt-0.5 block text-[13px] text-muted">{insight.body}</span>
                </span>
                {tappable && <ChevronRightIcon className="size-4 shrink-0 self-center text-muted" aria-hidden="true" />}
              </>
            )
            return (
              <li key={insight.id} className="card px-4 py-1.5">
                {insight.href ? (
                  <a href={insight.href} className={rowButton}>
                    {content}
                  </a>
                ) : tappable ? (
                  <button onClick={() => setOpen(insight)} className={rowButton}>
                    {content}
                  </button>
                ) : (
                  <div className="flex items-center gap-3 py-2.5">{content}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {insights && insights.length < 4 && current && (
        <p className="px-1 text-[13px] text-muted">More insights appear as the month goes on and more payments come in.</p>
      )}

      {open?.entries && (
        <DrillSheet
          title={open.title}
          subtitle={monthName}
          entries={open.entries}
          categories={categories}
          onOpen={(entry) => {
            setOpen(null)
            const transaction = byId.get(originalId(entry.id))
            if (transaction) onOpen(transaction)
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}

export default Insights
