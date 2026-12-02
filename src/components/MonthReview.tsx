// Month in Review: a short, swipeable recap of a finished month, like a story.
// Swipe (or tap the right/left side, or use the arrow keys) to move; X closes.
//   1. Intro  2. Money in, out, saved  3. Where it went  4. Highlights
//   5. Rhythm (busiest weekday, no-spend days, calendar)  6. Coming up next month
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'
import { useBudgets } from '../lib/budgets'
import { buildDashboard } from '../lib/dashboard'
import { useRangeTransactions } from '../lib/data'
import { expectedTotal, useExpectedIncome } from '../lib/expectedIncome'
import { formatMoney, toISODate } from '../lib/format'
import { periodContaining, shiftPeriod } from '../lib/period'
import { maskPercent } from '../lib/privacy'
import { originalId } from '../lib/splits'
import { shopKey } from '../lib/subscriptions'
import type { Category, Group } from '../lib/types'
import SpendingCalendar from './charts/SpendingCalendar'
import { focusRing } from './ui'

type Props = { year: number; month: number; categories: Category[]; groups: Group[]; version: number; onClose: () => void }

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const percent = (f: number) => maskPercent(`${Math.round(Math.abs(f) * 100)}%`)

function MonthReview({ year, month, categories, groups, version, onClose }: Props) {
  const period = periodContaining('month', new Date(year, month, 1))
  const previous = shiftPeriod(period, -1)
  const [range] = useState(() => ({ start: toISODate(previous.start), end: toISODate(new Date(year, month + 1, 1)) }))
  const { rows } = useRangeTransactions(range.start, range.end, version)
  const { goal } = useBudgets(version)
  const { entries: expected } = useExpectedIncome(version)
  const [page, setPage] = useState(0)
  const pager = useRef<HTMLDivElement>(null)

  const monthName = period.start.toLocaleDateString('en-GB', { month: 'long' })
  const previousName = previous.start.toLocaleDateString('en-GB', { month: 'long' })
  const nextName = new Date(year, month + 1, 1).toLocaleDateString('en-GB', { month: 'long' })

  // Keyboard focus moves into the recap; don't scroll the page behind while open
  const dialog = useRef<HTMLDivElement>(null)
  useEffect(() => {
    dialog.current?.focus()
    const body = document.body
    body.style.overflow = 'hidden'
    return () => {
      body.style.overflow = ''
    }
  }, [])

  function go(by: number) {
    const el = pager.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: (page + by) * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' })
  }

  const monthKey = toISODate(period.start).slice(0, 7)
  const thisRows = rows?.filter((t) => t.date.startsWith(monthKey)) ?? null
  const previousRows = rows?.filter((t) => !t.date.startsWith(monthKey)) ?? []
  const d = thisRows ? buildDashboard(period, thisRows, previousRows, categories, groups) : null

  let pages: ReactNode[] = []
  if (d && thisRows) {
    // Whole payments (a split purchase counts once)
    const payments = new Map<string, { merchant: string; amount: number; date: string }>()
    for (const e of d.spending) {
      const id = originalId(e.id)
      const p = payments.get(id) ?? { merchant: e.merchant ?? e.note ?? 'Payment', amount: 0, date: e.date }
      p.amount += e.amount
      payments.set(id, p)
    }
    const biggest = [...payments.values()].sort((a, b) => b.amount - a.amount)[0]
    const visits = new Map<string, { name: string; count: number; total: number }>()
    for (const p of payments.values()) {
      const key = shopKey(p.merchant)
      if (!key) continue
      const v = visits.get(key) ?? { name: p.merchant, count: 0, total: 0 }
      v.count += 1
      v.total += p.amount
      visits.set(key, v)
    }
    const topShop = [...visits.values()].sort((a, b) => b.count - a.count || b.total - a.total)[0]

    const perDay = d.trend.map((p) => p.amount)
    const noSpendDays = perDay.filter((a) => a === 0).length
    const perWeekday = Array.from({ length: 7 }, () => ({ total: 0, days: 0 }))
    perDay.forEach((amount, i) => {
      const w = new Date(year, month, i + 1).getDay()
      perWeekday[w].total += amount
      perWeekday[w].days += 1
    })
    const busiest = perWeekday.map((w, i) => ({ i, avg: w.days ? w.total / w.days : 0 })).sort((a, b) => b.avg - a.avg)[0]

    const change = d.comparison.change
    const nextExpected = expected ? expectedTotal(expected, year, month + 1) : 0
    const topGroups = d.groups.slice(0, 4)
    const most = Math.max(...topGroups.map((g) => g.amount), 1)

    pages = [
      <Page key="intro" hero>
        <p className="text-[15px] font-semibold tracking-wide text-white/70 uppercase">Month in review</p>
        <h2 className="mt-2 text-5xl leading-none font-bold tracking-tight">{monthName}</h2>
        <p className="mt-4 text-lg text-white/80">{period.start.getFullYear()}</p>
        <p className="mt-auto text-white/70">Swipe to see how it went →</p>
      </Page>,

      <Page key="money">
        <Label>Money</Label>
        <Big>{formatMoney(d.moneyOut)}</Big>
        <p className="text-lg text-muted">spent in {monthName}</p>
        {change !== null && (
          <p className={`mt-3 text-lg font-semibold ${change <= 0 ? 'text-positive' : 'text-[var(--color-cat-4)]'}`}>
            {change <= 0 ? '↓' : '↑'} {percent(change)} {change <= 0 ? 'less' : 'more'} than {previousName}
          </p>
        )}
        <div className="mt-8 grid grid-cols-2 gap-3">
          <Stat label="Money in" value={formatMoney(d.moneyIn)} />
          <Stat label={d.left >= 0 ? 'Saved' : 'Overspent'} value={formatMoney(Math.abs(d.left))} tone={d.left >= 0 ? 'good' : 'bad'} />
        </div>
        {d.savingsRate !== null && d.savingsRate > 0 && (
          <p className="mt-4 text-muted">
            You kept <span className="font-semibold text-fg">{percent(d.savingsRate)}</span> of your income
            {goal !== null && (d.savingsRate >= goal ? `, above your ${percent(goal)} goal ✓` : `; your goal is ${percent(goal)}`)}.
          </p>
        )}
      </Page>,

      <Page key="where">
        <Label>Where it went</Label>
        <ul className="mt-6 flex flex-col gap-5">
          {topGroups.map((g) => (
            <li key={g.key}>
              <p className="flex justify-between text-lg">
                <span className="font-semibold">{g.name}</span>
                <span className="money">{formatMoney(g.amount)}</span>
              </p>
              <span className="mt-2 block h-3 rounded-full bg-raised">
                <span className="grow block h-3 rounded-full" style={{ width: `${(g.amount / most) * 100}%`, background: g.colour }} />
              </span>
            </li>
          ))}
        </ul>
        {d.categories[0] && (
          <p className="mt-auto text-muted">
            Top category: <span className="font-semibold text-fg">{d.categories[0].name}</span>, {formatMoney(d.categories[0].amount)} in{' '}
            {d.categories[0].count} {d.categories[0].count === 1 ? 'payment' : 'payments'}.
          </p>
        )}
      </Page>,

      <Page key="highlights">
        <Label>Highlights</Label>
        {biggest && (
          <div className="mt-6 rounded-[20px] bg-raised p-5">
            <p className="text-sm text-muted">Biggest purchase</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">{formatMoney(biggest.amount)}</p>
            <p className="mt-1 truncate text-muted">
              {biggest.merchant} · {new Date(`${biggest.date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
            </p>
          </div>
        )}
        {topShop && topShop.count > 1 && (
          <div className="mt-3 rounded-[20px] bg-raised p-5">
            <p className="text-sm text-muted">Most visited</p>
            <p className="mt-1 truncate text-2xl font-bold tracking-tight">{topShop.name}</p>
            <p className="mt-1 text-muted">
              {topShop.count} times · {formatMoney(topShop.total)} in total
            </p>
          </div>
        )}
        <p className="mt-auto text-muted">
          {payments.size} {payments.size === 1 ? 'payment' : 'payments'} in total, {formatMoney(payments.size ? d.moneyOut / payments.size : 0)} on average.
        </p>
      </Page>,

      <Page key="rhythm">
        <Label>Your rhythm</Label>
        <p className="mt-4 text-2xl leading-snug font-semibold">
          {busiest && busiest.avg > 0 ? (
            <>
              {WEEKDAYS[busiest.i]}s cost the most, about <span className="text-accent">{formatMoney(busiest.avg)}</span> each.
            </>
          ) : (
            'A quiet month.'
          )}
        </p>
        <p className="mt-2 text-lg text-muted">
          <span className="font-semibold text-positive">{noSpendDays}</span> days without spending anything.
        </p>
        <div className="mt-6">
          <SpendingCalendar year={year} month={month} perDay={perDay} todayIndex={-1} markers={new Map()} onSelect={() => {}} />
        </div>
      </Page>,

      <Page key="next">
        <Label>Coming up</Label>
        <h3 className="mt-4 text-3xl font-bold tracking-tight">{nextName}</h3>
        {nextExpected > 0 ? (
          <p className="mt-3 text-lg text-muted">
            <span className="font-semibold text-positive">{formatMoney(nextExpected, '+')}</span> expected to come in.
          </p>
        ) : (
          <p className="mt-3 text-lg text-muted">No income planned yet. You can add it in Plan.</p>
        )}
        {d.categories[0] && (
          <p className="mt-3 text-lg text-muted">
            Keep an eye on <span className="font-semibold text-fg">{d.categories[0].name}</span>, your biggest category in {monthName}.
          </p>
        )}
        <button onClick={onClose} className={`press btn-primary mt-auto w-full rounded-[14px] py-3.5 font-semibold ${focusRing}`}>
          Done
        </button>
      </Page>,
    ]
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex flex-col bg-canvas"
      role="dialog"
      aria-modal="true"
      aria-label={`${monthName} in review`}
      tabIndex={-1}
      ref={dialog}
      // Escape closes, the arrow keys move between pages
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose()
        if (e.key === 'ArrowRight') go(1)
        if (e.key === 'ArrowLeft') go(-1)
      }}
    >
      {/* Progress: one bar per page */}
      <div className="flex items-center gap-3 px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-2">
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {(pages.length ? pages : [0]).map((_, i) => (
            <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i <= page ? 'bg-fg' : 'bg-fg/20'}`} />
          ))}
        </div>
        <button onClick={onClose} aria-label="Close" className={`press grid size-9 place-items-center rounded-xl bg-white/10 ${focusRing}`}>
          <XMarkIcon className="size-5" aria-hidden="true" />
        </button>
      </div>

      <div
        ref={pager}
        onScroll={(e) => setPage(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onClick={(e) => {
          // Tap the right third to go on, the left third to go back
          if ((e.target as HTMLElement).closest('button')) return
          const x = e.clientX / window.innerWidth
          if (x > 0.66) go(1)
          else if (x < 0.33) go(-1)
        }}
        className="flex flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
        aria-live="polite"
      >
        {pages.length ? pages : <Page key="loading">{''}</Page>}
      </div>
    </div>
  )
}

function Page({ children, hero }: { children: ReactNode; hero?: boolean }) {
  return (
    <section className="flex w-full shrink-0 snap-center flex-col px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <div className={`mx-auto flex w-full max-w-md flex-1 flex-col rounded-[28px] p-6 ${hero ? 'hero-card' : 'card'}`}>{children}</div>
    </section>
  )
}

const Label = ({ children }: { children: ReactNode }) => <p className="text-sm font-semibold tracking-wide text-accent uppercase">{children}</p>
const Big = ({ children }: { children: ReactNode }) => <p className="mt-4 text-[52px] leading-none font-bold tracking-[-0.03em]">{children}</p>

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-[18px] bg-raised px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className={`text-xl font-bold ${tone === 'good' ? 'text-positive' : tone === 'bad' ? 'text-danger' : ''}`}>{value}</p>
    </div>
  )
}

export default MonthReview

