// Insights tab: short notes about this month, worked out from my own history.
// Amber = worth a look, green = good news, blue = good to know. Tap a note to see
// the payments behind it (or to go to the right screen).
import { useEffect, useState, type ComponentType, type SVGProps } from 'react'
import {
  ArrowPathIcon,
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
import ErrorText from '../components/ErrorText'
import ScreenHeader from '../components/ScreenHeader'
import { SkeletonRows } from '../components/Skeleton'
import { rowButton } from '../components/ui'
import { useBudgets } from '../lib/budgets'
import { useRangeTransactions } from '../lib/data'
import { toISODate } from '../lib/format'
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
    const monthName = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    return { start: toISODate(from), end: toISODate(until), monthName }
  })
  const { rows, error } = useRangeTransactions(range.start, range.end, version)
  const { budgets, goal } = useBudgets(version)
  const [hidden, setHidden] = useState<string[] | null>(null)
  useEffect(() => {
    fetchHiddenSubscriptions()
      .then(setHidden)
      .catch(() => setHidden([]))
  }, [version])

  const [open, setOpen] = useState<Insight | null>(null)
  const ready = rows && budgets && hidden
  const insights = ready
    ? buildInsights({
        transactions: rows,
        categories,
        groups,
        budgets,
        goal,
        subscriptions: detectSubscriptions(rows, hidden),
      })
    : null
  const byId = new Map((rows ?? []).map((t) => [t.id, t]))
  const monthName = range.monthName

  return (
    <div className="flex flex-col gap-[14px]">
      <ScreenHeader title="Insights" />
      <p className="-mt-1 text-[13px] text-muted">{monthName} so far, compared with your last few months.</p>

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

      {insights && insights.length < 4 && (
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
