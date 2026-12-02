// Trends: how spending moves month to month. Start with everything (stacked by
// group, money in as a dotted line), tap a group to see its categories, tap a
// category to see it alone. Tap a month on the chart to see its payments.
import { useState } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import MonthlyBars from '../components/charts/MonthlyBars'
import DrillSheet from '../components/DrillSheet'
import ErrorText from '../components/ErrorText'
import ScreenHeader from '../components/ScreenHeader'
import { SkeletonRows } from '../components/Skeleton'
import { focusRing, rowButton } from '../components/ui'
import { isSpending } from '../lib/dashboard'
import { useRangeTransactions } from '../lib/data'
import { formatMoney, toISODate } from '../lib/format'
import { maskPercent } from '../lib/privacy'
import { expandSplits, originalId } from '../lib/splits'
import { buildTrends, categoriesOfGroup, lastMonths, monthlyAverage, type Series } from '../lib/trends'
import type { Category, Group, Transaction } from '../lib/types'

type Props = { categories: Category[]; groups: Group[]; version: number; onOpen: (t: Transaction) => void }

type Focus = { level: 'all' } | { level: 'group'; key: string; name: string } | { level: 'category'; key: string; name: string; group?: Focus }

const RANGES = [6, 12] as const

/** A tiny line of the monthly values */
function Sparkline({ values, colour }: { values: number[]; colour: string }) {
  const max = Math.max(...values, 1)
  const step = 56 / Math.max(values.length - 1, 1)
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(18 - (v / max) * 16).toFixed(1)}`).join(' ')
  return (
    <svg viewBox="0 0 56 20" className="h-5 w-14 shrink-0" aria-hidden="true">
      <polyline points={points} fill="none" stroke={colour} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

function Trends({ categories, groups, version, onOpen }: Props) {
  const [count, setCount] = useState<(typeof RANGES)[number]>(6)
  const [today] = useState(() => new Date())
  // Always load 12 months, so switching 6 <-> 12 is instant
  const [range] = useState(() => ({
    start: toISODate(new Date(today.getFullYear(), today.getMonth() - 11, 1)),
    end: toISODate(new Date(today.getFullYear(), today.getMonth() + 1, 1)),
  }))
  const { rows, error } = useRangeTransactions(range.start, range.end, version)
  const [focus, setFocus] = useState<Focus>({ level: 'all' })
  const [drill, setDrill] = useState<{ title: string; entries: Transaction[] } | null>(null)

  const months = lastMonths(count, today)
  const trends = rows ? buildTrends(rows, categories, groups, months) : null

  // What the chart and the list show at this level
  let series: Series[] = []
  let children: Series[] = []
  if (trends) {
    if (focus.level === 'all') {
      series = trends.groups
      children = trends.groups
    } else if (focus.level === 'group') {
      series = categoriesOfGroup(trends, focus.key, categories)
      children = series
    } else {
      series = trends.categories.filter((s) => s.key === focus.key)
    }
  }
  const shownTotal = months.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0))
  const average = monthlyAverage(shownTotal, months)
  const lastFull = shownTotal.at(-2) ?? 0
  const title = focus.level === 'all' ? 'All spending' : focus.name

  /** Payments behind one month at this level */
  function drillMonth(i: number) {
    if (!rows) return
    const byId = new Map(categories.map((c) => [c.id, c]))
    const inFocus = (t: Transaction) => {
      if (focus.level === 'all') return true
      const category = t.category_id ? byId.get(t.category_id) : undefined
      if (focus.level === 'category') return (category?.id ?? 'uncategorized') === focus.key
      const groupKey = category ? (category.group_id ?? 'none') : 'uncategorized'
      return groupKey === focus.key
    }
    const entries = expandSplits(rows).filter((t) => t.date.startsWith(months[i].key) && isSpending(t, byId) && inFocus(t))
    setDrill({ title: `${title} · ${months[i].long}`, entries })
  }

  function open(child: Series) {
    if (focus.level === 'all') setFocus({ level: 'group', key: child.key, name: child.name })
    else setFocus({ level: 'category', key: child.key, name: child.name, group: focus })
  }

  function back() {
    if (focus.level === 'category' && focus.group) setFocus(focus.group)
    else setFocus({ level: 'all' })
  }

  const byOriginal = new Map((rows ?? []).map((t) => [t.id, t]))

  return (
    <div className="flex flex-col gap-[14px]">
      <ScreenHeader
        title="Trends"
        action={
          <div role="radiogroup" aria-label="How many months" className="grid grid-cols-2 rounded-[12px] bg-raised p-[3px]">
            {RANGES.map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={count === n}
                onClick={() => setCount(n)}
                className={`rounded-[9px] px-3 py-1.5 text-[13px] font-semibold text-muted aria-checked:bg-[#1e3a8a] aria-checked:text-white ${focusRing}`}
              >
                {n} mo
              </button>
            ))}
          </div>
        }
      />

      {error && <ErrorText>Couldn’t load your history: {error}. Check your connection and reload the page.</ErrorText>}
      {!trends && !error && (
        <div className="card p-[18px]">
          <SkeletonRows count={5} />
        </div>
      )}

      {trends && (
        <section className="card flex flex-col gap-3 p-[18px]">
          <div className="flex items-start gap-2">
            {focus.level !== 'all' && (
              <button onClick={back} aria-label="Back" className={`press -ml-1 grid size-8 shrink-0 place-items-center rounded-lg bg-raised text-accent ${focusRing}`}>
                <ChevronLeftIcon className="size-4" aria-hidden="true" />
              </button>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-semibold">{title}</h2>
              <p className="text-[13px] text-muted">
                Average {formatMoney(average)} a month · last month {formatMoney(lastFull)}
              </p>
            </div>
          </div>

          {series.length > 0 ? (
            <MonthlyBars months={months} series={series} moneyIn={focus.level === 'all' ? trends.moneyIn : undefined} onSelect={drillMonth} />
          ) : (
            <p className="py-6 text-center text-muted">No spending here in these months.</p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            {focus.level === 'all' && (
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 border-t-2 border-dotted border-positive" aria-hidden="true" /> Money in
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px] bg-fg/40" aria-hidden="true" /> {months.at(-1)!.label} so far
            </span>
            <span className="ml-auto">Tap a month to see it</span>
          </div>
        </section>
      )}

      {/* The parts of this level: tap to look closer */}
      {trends && children.length > 0 && (
        <section className="card px-4 py-1.5">
          <h2 className="sr-only">{focus.level === 'all' ? 'Groups' : 'Categories'}</h2>
          <ul>
            {children.map((child) => {
              const avg = monthlyAverage(child.values, months)
              const last = child.values.at(-2) ?? 0
              const change = avg > 0 ? last / avg - 1 : null
              return (
                <li key={child.key} className="border-b border-line last:border-0">
                  <button onClick={() => open(child)} className={rowButton}>
                    <span className="size-3 shrink-0 rounded-full" style={{ background: child.colour, opacity: child.opacity ?? 1 }} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-medium">{child.name}</span>
                      <span className="block text-[12px] text-muted">
                        {formatMoney(avg)} a month
                        {change !== null && last === 0 && <span className="text-positive"> · none last month</span>}
                        {change !== null && last > 0 && Math.abs(change) >= 0.15 && (
                          <span className={change > 0 ? 'text-[var(--color-cat-4)]' : 'text-positive'}>
                            {' '}
                            · last month {change > 0 ? '↑' : '↓'} {maskPercent(`${Math.round(Math.abs(change) * 100)}%`)}
                          </span>
                        )}
                      </span>
                    </span>
                    <Sparkline values={child.values.filter((_, i) => months[i].finished)} colour={child.colour} />
                    <ChevronRightIcon className="size-4 shrink-0 text-muted" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {drill && (
        <DrillSheet
          title={drill.title}
          subtitle="Spent"
          entries={drill.entries}
          categories={categories}
          onOpen={(entry) => {
            setDrill(null)
            const t = byOriginal.get(originalId(entry.id))
            if (t) onOpen(t)
          }}
          onClose={() => setDrill(null)}
        />
      )}
    </div>
  )
}

export default Trends
