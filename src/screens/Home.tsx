// Home = the dashboard for one week, month or year ("Midnight" design, DESIGN.md):
// hero card with what's left, savings rate, comparison with the previous period,
// my groups, where the money went, spending so far, and the latest transactions.
// On a laptop: summary left, transactions right.
import { Suspense, lazy, useState, type ReactNode } from 'react'
import { ArrowTrendingUpIcon, ChevronLeftIcon, ChevronRightIcon, SparklesIcon } from '@heroicons/react/24/outline'
import CashFlowChart from '../components/charts/CashFlowChart'
import CategoryRows from '../components/charts/CategoryRows'
import SpendingCalendar, { type DayMarker } from '../components/charts/SpendingCalendar'
import ChartSection from '../components/charts/ChartSection'
import GroupBar from '../components/charts/GroupBar'
import DrillSheet from '../components/DrillSheet'
import { HideAmountsButton, MenuButton } from '../components/ScreenHeader'
import BankBanner from '../components/BankBanner'
import ErrorText from '../components/ErrorText'
import ForecastCard from '../components/ForecastCard'
import MonthReview from '../components/MonthReview'
import { SkeletonBlock, SkeletonRows } from '../components/Skeleton'
import BudgetRows from '../components/BudgetRows'
import TransactionList from '../components/TransactionList'
import { focusRing } from '../components/ui'
import { budgetStatuses, useBudgets } from '../lib/budgets'
import { buildDashboard, type Slice } from '../lib/dashboard'
import { useRangeTransactions } from '../lib/data'
import { formatMoney, formatSigned, toISODate } from '../lib/format'
import { expectedStatuses, useExpectedIncome } from '../lib/expectedIncome'
import { buildForecast } from '../lib/forecast'
import { buildCashFlow } from '../lib/cashflow'
import { detectSubscriptions, subscriptionAlerts, useDismissedAlerts, useHiddenSubscriptions } from '../lib/subscriptions'
import {
  KIND_LABELS,
  PERIOD_KINDS,
  bucketIndex,
  isCurrentPeriod,
  moveDate,
  periodContaining,
  periodLabel,
  periodPhrase,
  periodRange,
  previousName,
  rememberKind,
  rememberedKind,
  shiftPeriod,
  type Period,
  type PeriodKind,
} from '../lib/period'
import type { Category, Group, Transaction } from '../lib/types'
import { originalId } from '../lib/splits'
import { useCountUp } from '../lib/useCountUp'
import { maskPercent, usePrivacy } from '../lib/privacy'

// The chart library is big, so the trend chart loads separately, after the screen
// is already showing: the app opens faster, and the chart appears a moment later.
const TrendChart = lazy(() => import('../components/charts/TrendChart'))

/** Holds the space while a chart loads, so the page doesn't jump. */
function ChartSlot({ height, children }: { height: number; children: ReactNode }) {
  return <Suspense fallback={<SkeletonBlock className="w-full" />}>{<div style={{ minHeight: height }}>{children}</div>}</Suspense>
}

type Props = { categories: Category[]; groups: Group[]; version: number; onOpen: (t: Transaction) => void }

const RECENT_COUNT = 8

/** 0.31 -> "31%". Small changes keep one decimal, so it never says just "0%": 0.004 -> "0,4%". */
const percent = (fraction: number) => {
  const value = Math.abs(fraction) * 100
  return maskPercent(value < 9.95 && Math.round(value) !== value ? `${value.toFixed(1).replace('.', ',')}%` : `${Math.round(value)}%`)
}

function greeting(): string {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

/** The big amount: "€275" large, ",85" smaller and softer (DESIGN.md "Type") */
function HeroAmount({ amount, danger }: { amount: number; danger: boolean }) {
  const text = formatSigned(Math.round(amount * 100) / 100)
  const [whole, cents] = text.split(',')
  return (
    <p className={`mt-1.5 text-[52px] leading-none font-bold tracking-[-0.03em] ${danger ? 'text-danger' : 'text-white'}`}>
      {whole}
      {/* No cents while "Hide amounts" is on (the text is just €••••) */}
      {cents !== undefined && <span className="text-[0.45em] font-semibold tracking-normal opacity-70">,{cents}</span>}
    </p>
  )
}

/** Small ring showing the savings rate: full ring = goal reached (or 100% saved, without a goal) */
function SavingsRing({ rate }: { rate: number }) {
  const r = 18
  const circumference = 2 * Math.PI * r
  const filled = Math.max(0, Math.min(1, rate)) * circumference
  return (
    <svg viewBox="0 0 44 44" className="size-11 -rotate-90" aria-hidden="true">
      <circle cx="22" cy="22" r={r} fill="none" stroke="rgb(255 255 255 / .06)" strokeWidth="5" />
      <circle
        cx="22"
        cy="22"
        r={r}
        fill="none"
        stroke="var(--color-positive)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${filled} ${circumference}`}
      />
    </svg>
  )
}

/** What a drill-down sheet shows */
type Drill = { title: string; subtitle: string; entries: Transaction[]; extra?: ReactNode }

function Home({ categories, groups, version, onOpen }: Props) {
  // What I'm looking at = a kind (week/month/year) + a date I've moved to (the "anchor").
  // Switching kind keeps the anchor: May -> Year -> Month brings me back to May.
  const [kind, setKind] = useState<PeriodKind>(rememberedKind)
  const [anchor, setAnchor] = useState(() => new Date())
  const period: Period = periodContaining(kind, anchor)
  const previous = shiftPeriod(period, -1)
  const range = periodRange(period)
  const previousRange = periodRange(previous)
  const thisPeriod = useRangeTransactions(range.start, range.end, version)
  const lastPeriod = useRangeTransactions(previousRange.start, previousRange.end, version)
  const loading = thisPeriod.rows === null

  const d = buildDashboard(period, thisPeriod.rows ?? [], lastPeriod.rows ?? [], categories, groups)
  const isCurrent = isCurrentPeriod(period)
  const thisMonthNow = period.kind === 'month' && isCurrent

  // Expected income (Plan) and, for the month I'm in, the end-of-month forecast
  const [today] = useState(() => new Date())
  const privacy = usePrivacy() // "Hide amounts": also hides the savings ring (it shows a percentage)
  const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1)
  const lastMonthName = lastMonth.toLocaleDateString('en-GB', { month: 'long' })
  const [reviewing, setReviewing] = useState(false) // Month in Review open
  const { entries: expected } = useExpectedIncome(version)
  const hidden = useHiddenSubscriptions(version)
  const [historyRange] = useState(() => ({
    start: toISODate(new Date(today.getFullYear(), today.getMonth() - 3, 1)),
    end: toISODate(new Date(today.getFullYear(), today.getMonth(), 1)),
  }))
  const history = useRangeTransactions(historyRange.start, historyRange.end, version)
  const incomeStatuses =
    period.kind === 'month' && expected && thisPeriod.rows
      ? expectedStatuses(expected, period.start.getFullYear(), period.start.getMonth(), thisPeriod.rows)
      : []
  const pending = thisMonthNow ? incomeStatuses.reduce((sum, s) => sum + Math.round(s.remaining * 100), 0) / 100 : 0
  const subscriptions =
    thisMonthNow && history.rows && thisPeriod.rows && hidden ? detectSubscriptions([...history.rows, ...thisPeriod.rows], hidden, today) : null
  const dismissedAlerts = useDismissedAlerts(version)
  const alerts = subscriptions && dismissedAlerts ? subscriptionAlerts(subscriptions, dismissedAlerts, today) : []
  const forecast =
    thisMonthNow && subscriptions && history.rows && thisPeriod.rows && !loading
      ? buildForecast({
          today,
          monthRows: thisPeriod.rows,
          historyRows: history.rows,
          categories,
          statuses: incomeStatuses,
          subscriptions,
          goal: null, // filled in below, once budgets have loaded
          moneyIn: d.moneyIn,
          income: d.income,
          spentSoFar: d.moneyOut,
        })
      : null

  // Income arrives once or twice a month, so most weeks have none: "left" would
  // show red every week. A week's big number is what I spent instead; so is a
  // month's, while no income has come in and none is expected.
  const noIncomeYet = period.kind === 'month' && d.moneyIn === 0 && pending === 0
  const showSpent = period.kind === 'week' || noIncomeYet
  const left = d.left + pending // what's left, counting income still expected this month
  const shownAmount = useCountUp(showSpent ? d.moneyOut : left)
  const overspent = !showSpent && left < 0
  const phrase = periodPhrase(period)
  const previousLabel = previousName(period, d.comparison.samePoint)

  // Budgets (monthly) and the savings goal
  const { budgets, goal } = useBudgets(version)
  const statuses = budgets && period.kind === 'month' ? budgetStatuses(budgets, d.spending, categories, groups) : []
  const goalReached = goal !== null && d.savingsRate !== null && d.savingsRate >= goal
  const plan =
    forecast && goal !== null && subscriptions && history.rows && thisPeriod.rows
      ? buildForecast({
          today,
          monthRows: thisPeriod.rows,
          historyRows: history.rows,
          categories,
          statuses: incomeStatuses,
          subscriptions,
          goal,
          moneyIn: d.moneyIn,
          income: d.income,
          spentSoFar: d.moneyOut,
        })
      : forecast
  const trendPoints = plan ? d.trend.map((p, i) => ({ ...p, forecast: plan.line[i] ?? null })) : d.trend

  // ---- Drill-downs: tap a group, a category or a day to see what's behind it ----
  const [drill, setDrill] = useState<Drill | null>(null)
  const [openGroup, setOpenGroup] = useState<string | null>(null) // group expanded in "By group"
  const [showAllCategories, setShowAllCategories] = useState(false) // "Other (n more)" expanded
  const byId = new Map((thisPeriod.rows ?? []).map((t) => [t.id, t]))
  const periodName = periodLabel(period)

  /** Opening a payment from a drill-down: open its transaction (the whole thing, if it's a split part) */
  function openEntry(entry: Transaction) {
    const transaction = byId.get(originalId(entry.id))
    setDrill(null)
    if (transaction) onOpen(transaction)
  }

  function drillCategory(slice: Slice) {
    if (slice.key === 'other') return setShowAllCategories(true)
    setDrill({ title: slice.name, subtitle: periodName, entries: d.spending.filter((e) => e.category_id === slice.key) })
  }

  function selectGroup(key: string) {
    if (key === 'uncategorized') {
      return setDrill({ title: 'Not sorted yet', subtitle: periodName, entries: d.spending.filter((e) => !e.category_id) })
    }
    setOpenGroup(openGroup === key ? null : key)
  }

  function drillPoint(index: number) {
    const point = d.trend[index]
    if (!point) return
    const marker = period.kind === 'month' ? markers.get(index) : undefined
    const extra = marker && (
      <ul className="flex flex-col gap-1.5">
        {(marker.income ?? []).map((x) => (
          <li key={`in-${x.name}`} className="flex justify-between rounded-[14px] bg-raised px-3 py-2.5 text-[14px]">
            <span>{x.name}, expected</span>
            <span className="money font-semibold text-positive">{formatMoney(x.amount, '+')}</span>
          </li>
        ))}
        {(marker.subscriptions ?? []).map((x) => (
          <li key={`sub-${x.name}`} className="flex justify-between rounded-[14px] bg-raised px-3 py-2.5 text-[14px]">
            <span>{x.name}, subscription due</span>
            <span className="money font-semibold">{formatMoney(x.amount, '−')}</span>
          </li>
        ))}
      </ul>
    )
    setDrill({ title: point.tooltip, subtitle: 'Spent', entries: d.spending.filter((e) => bucketIndex(period, e.date) === index), extra })
  }

  // Calendar dots: income still expected and subscriptions still due, on their day
  const markers = new Map<number, DayMarker>()
  if (thisMonthNow) {
    for (const s of incomeStatuses) {
      if (s.remaining <= 0) continue
      const i = Math.max(Number(s.due.slice(8)), today.getDate()) - 1 // a late one shows today
      const m = markers.get(i) ?? {}
      markers.set(i, { ...m, income: [...(m.income ?? []), { name: s.entry.name, amount: s.remaining }] })
    }
    for (const s of plan?.upcoming ?? []) {
      const i = Number(s.date.slice(8)) - 1
      const m = markers.get(i) ?? {}
      markers.set(i, { ...m, subscriptions: [...(m.subscriptions ?? []), { name: s.name, amount: s.amount }] })
    }
  }

  /** Tapping a group in the cash flow: the payments in that group */
  function drillGroup(key: string) {
    const part = d.groups.find((g) => g.key === key)
    if (!part) return
    const groupOf = (e: Transaction) => {
      const category = e.category_id ? categories.find((c) => c.id === e.category_id) : undefined
      return category ? (category.group_id ?? 'none') : 'uncategorized'
    }
    setDrill({ title: part.name, subtitle: periodName, entries: d.spending.filter((e) => groupOf(e) === key) })
  }

  const flow =
    period.kind !== 'week' && thisPeriod.rows
      ? buildCashFlow({
          rows: thisPeriod.rows,
          categories,
          groups: d.groups,
          pending: thisMonthNow ? incomeStatuses : [],
          current: isCurrent,
        })
      : null

  const openGroupPart = d.groups.find((g) => g.key === openGroup)
  const groupCategories = openGroupPart
    ? d.allCategories.filter((s) => (openGroup === 'none' ? !s.category?.group_id : s.category?.group_id === openGroup))
    : []

  function changeKind(next: PeriodKind) {
    rememberKind(next)
    setKind(next)
  }

  /** ‹ › move the anchor by one period: a year back from May 2026 is May 2025 */
  function move(by: number) {
    setAnchor(moveDate(anchor, kind, by))
  }

  const arrowClass = `press grid size-10 place-items-center rounded-xl bg-raised text-accent disabled:text-muted/30 ${focusRing}`

  return (
    <div className="flex flex-col gap-[14px]">
      {/* EB menu button · greeting + period · ‹ › */}
      <header className="flex items-center gap-3">
        <MenuButton />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted">{greeting()}</p>
          <h1 className="truncate text-xl font-semibold" aria-live="polite">
            {periodLabel(period)}
          </h1>
        </div>
        <div className="flex gap-1">
          <HideAmountsButton />
          <button onClick={() => move(-1)} aria-label={`Previous ${period.kind}`} className={arrowClass}>
            <ChevronLeftIcon className="size-5" aria-hidden="true" />
          </button>
          <button onClick={() => move(1)} aria-label={`Next ${period.kind}`} disabled={isCurrent} className={arrowClass}>
            <ChevronRightIcon className="size-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Week · Month · Year */}
      <div className="flex items-center gap-2">
        <div role="radiogroup" aria-label="Period" className="grid flex-1 grid-cols-3 rounded-[14px] bg-raised p-[3px]">
          {PERIOD_KINDS.map((k) => (
            <button
              key={k}
              role="radio"
              aria-checked={period.kind === k}
              onClick={() => changeKind(k)}
              className={`rounded-[11px] py-2 text-[13px] font-semibold text-muted transition-colors aria-checked:bg-[#1e3a8a] aria-checked:text-white aria-checked:shadow-[0_4px_12px_rgb(30_58_138_/_0.5)] ${focusRing}`}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>
        {!isCurrent && (
          <button
            onClick={() => setAnchor(new Date())}
            className={`press shrink-0 rounded-[14px] bg-raised px-3 py-2.5 text-[13px] font-semibold text-accent ${focusRing}`}
          >
            This {period.kind}
          </button>
        )}
      </div>

      {/* "4 payments to review" / "N26 access ends soon" (nothing when all is well) */}
      <BankBanner version={version} />

      {/* A subscription changed price or a new one started: details in Plan */}
      {alerts.length > 0 && (
        <a href="#/plan" className={`card flex items-center gap-3 px-4 py-3 ${focusRing}`}>
          <span
            className="grid size-10 shrink-0 place-items-center rounded-xl"
            style={{ color: 'var(--color-cat-4)', background: 'color-mix(in srgb, var(--color-cat-4) 16%, transparent)' }}
          >
            <ArrowTrendingUpIcon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold">{alerts.length === 1 ? alerts[0].title : `${alerts.length} subscription changes`}</span>
            <span className="block truncate text-[13px] text-muted">{alerts.length === 1 ? alerts[0].body : 'Prices changed or new ones started'}</span>
          </span>
          <ChevronRightIcon className="size-4 shrink-0 text-muted" aria-hidden="true" />
        </a>
      )}

      {/* First week of a month: last month's recap */}
      {today.getDate() <= 7 && (
        <button onClick={() => setReviewing(true)} className={`press hero-card flex items-center gap-3 px-4 py-3.5 text-left ${focusRing}`}>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15">
            <SparklesIcon className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">Your {lastMonthName} in review</span>
            <span className="block text-[13px] text-white/75">Money, highlights and your rhythm, in a few swipes</span>
          </span>
          <ChevronRightIcon className="size-4 shrink-0 text-white/70" aria-hidden="true" />
        </button>
      )}
      {reviewing && (
        <MonthReview
          year={lastMonth.getFullYear()}
          month={lastMonth.getMonth()}
          categories={categories}
          groups={groups}
          version={version}
          onClose={() => setReviewing(false)}
        />
      )}

      {(thisPeriod.error || lastPeriod.error) && (
        <ErrorText>
          Couldn't load transactions: {thisPeriod.error || lastPeriod.error}. Check your connection and reload the page.
        </ErrorText>
      )}

      <div className="grid gap-[14px] lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-6">
        {/* ---------------- Summary column ---------------- */}
        <div className="flex flex-col gap-[14px]">
          {/* The one bold moment: the hero card on the EB icon's gradient */}
          <section className="hero-card p-5">
            {loading ? (
              <div className="flex flex-col gap-3">
                <SkeletonBlock className="h-3 w-28 opacity-50" />
                <SkeletonBlock className="h-12 w-44 opacity-50" />
                <SkeletonBlock className="h-14 w-full opacity-50" />
              </div>
            ) : (
              <>
                {overspent ? (
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-danger">
                    <span aria-hidden="true">⚠</span> Overspent {phrase}
                  </p>
                ) : (
                  <p className="text-[13px] text-white/75">
                    {showSpent ? 'Spent' : 'Left'} {phrase}
                  </p>
                )}
                <HeroAmount amount={shownAmount} danger={overspent} />
                {pending > 0 && (
                  <p className="mt-1.5 text-[13px] text-white/75">
                    Counting {formatMoney(pending)} still expected from{' '}
                    {incomeStatuses
                      .filter((s) => s.remaining > 0)
                      .map((s) => s.entry.name)
                      .join(' and ')}
                  </p>
                )}
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-[14px] bg-white/[.08] px-3 py-2.5">
                    <p className="text-[11px] text-white/70">Money in</p>
                    <p className="text-[15px] font-semibold">{formatMoney(d.moneyIn)}</p>
                    {pending > 0 && <p className="text-[11px] text-white/70">+{formatMoney(pending)} expected</p>}
                  </div>
                  <div className="rounded-[14px] bg-white/[.08] px-3 py-2.5">
                    <p className="text-[11px] text-white/70">Money out</p>
                    <p className="text-[15px] font-semibold">{formatMoney(d.moneyOut)}</p>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* Savings rate and comparison with the previous period */}
          <dl className="grid grid-cols-2 gap-3">
            <div className="card flex items-start justify-between gap-2 p-4">
              <div>
                <dt className="text-xs text-muted">Savings rate</dt>
                {d.savingsRate === null ? (
                  <dd className="mt-1 text-sm text-muted">No income yet</dd>
                ) : d.savingsRate >= 0 ? (
                  <dd>
                    <span className="mt-1 block text-[22px] font-bold tracking-tight">{percent(d.savingsRate)}</span>
                    <span className="text-xs text-muted">of income saved</span>
                    {goal !== null && (
                      <span className={`mt-1 block text-xs font-medium ${goalReached ? 'text-positive' : 'text-muted'}`}>
                        {goalReached
                          ? `✓ Goal ${percent(goal)} reached`
                          : `Goal ${percent(goal)} · ${percent(goal - d.savingsRate)} to go`}
                      </span>
                    )}
                  </dd>
                ) : (
                  <dd className="text-danger">
                    <span className="mt-1 block text-[22px] font-bold tracking-tight">
                      <span aria-hidden="true">⚠ </span>
                      {percent(d.savingsRate)}
                    </span>
                    <span className="text-xs">more spent than earned</span>
                  </dd>
                )}
              </div>
              {d.savingsRate !== null && d.savingsRate >= 0 && !privacy.hidden && <SavingsRing rate={goal ? d.savingsRate / goal : d.savingsRate} />}
            </div>
            <div className="card p-4">
              <dt className="text-xs text-muted">vs {previousLabel}</dt>
              {d.comparison.change === null ? (
                <dd className="mt-1 text-sm text-muted">Nothing to compare</dd>
              ) : (
                <dd>
                  <span className="mt-1 block text-[22px] font-bold tracking-tight">
                    <span aria-hidden="true">{d.comparison.change < 0 ? '↓ ' : '↑ '}</span>
                    {percent(d.comparison.change)}
                  </span>
                  <span className="text-xs text-muted">
                    {formatMoney(Math.abs(d.moneyOut - d.comparison.previous))} {d.comparison.change < 0 ? 'less' : 'more'} spent
                  </span>
                </dd>
              )}
            </div>
          </dl>

          {/* Where this month is heading (the month I'm in only) */}
          {plan && (
            <ForecastCard
              forecast={plan}
              monthEnd={new Date(today.getFullYear(), today.getMonth() + 1, 0).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              goal={goal}
              moneyIn={d.moneyIn}
              spentSoFar={d.moneyOut}
            />
          )}

          {/* Budgets: month view only (they're monthly limits) */}
          {period.kind === 'month' && budgets && !loading && (
            <section className="card flex flex-col gap-3 p-[18px]">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-base font-semibold">Budgets</h2>
                <a href="#/plan" className={`rounded text-[13px] font-medium text-accent ${focusRing}`}>
                  {statuses.length ? 'Edit' : 'Set up'}
                </a>
              </div>
              {statuses.length ? (
                <BudgetRows
                  statuses={statuses}
                  onSelect={(s) => setDrill({ title: `${s.name} budget`, subtitle: periodName, entries: s.entries })}
                />
              ) : (
                <p className="text-[13px] text-muted">Set a monthly limit for a group like Food out, and see how close you are here.</p>
              )}
            </section>
          )}

          {loading ? (
            <div className="card p-[18px]">
              <SkeletonRows count={4} />
            </div>
          ) : d.moneyOut > 0 ? (
            <>
              <ChartSection
                title="By group"
                subtitle={
                  d.uncategorized > 0 && (
                    <>
                      {formatMoney(d.uncategorized)} not sorted yet ·{' '}
                      <a href="#/transactions" className={`rounded font-medium text-accent ${focusRing}`}>
                        Sort it
                      </a>
                    </>
                  )
                }
                chart={
                  <div className="flex flex-col gap-3">
                    <GroupBar parts={d.groups} selected={openGroupPart?.key ?? null} onSelect={selectGroup} />
                    {openGroupPart ? (
                      <div className="border-t border-line pt-3">
                        <p className="mb-1 flex justify-between text-xs font-medium text-muted">
                          <span>{openGroupPart.name}</span>
                          <span>{formatMoney(openGroupPart.amount)}</span>
                        </p>
                        <CategoryRows slices={groupCategories} onSelect={drillCategory} />
                      </div>
                    ) : (
                      <p className="text-xs text-muted">Tap a group to see its categories</p>
                    )}
                  </div>
                }
                tableHeading="Group"
                table={d.groups.map((g) => ({
                  label: g.name,
                  amount: g.amount,
                  extra: maskPercent(`${Math.round((g.amount / d.moneyOut) * 100)}%`),
                }))}
              />

              {flow && flow.total > 0 && (
                <ChartSection
                  title="Cash flow"
                  subtitle={`Where the money came from, and where it went ${phrase}`}
                  chart={<CashFlowChart flow={flow} onSelect={drillGroup} />}
                  tableHeading="Flow"
                  table={[
                    ...flow.sources.map((n) => ({ label: `In: ${n.name}`, amount: n.amount })),
                    ...flow.targets.map((n) => ({ label: `Out: ${n.name}`, amount: n.amount })),
                  ]}
                />
              )}

              <ChartSection
                title="Where it went"
                chart={
                  <div className="flex flex-col gap-2">
                    <CategoryRows slices={showAllCategories ? d.allCategories : d.categories} onSelect={drillCategory} />
                    {showAllCategories && d.allCategories.length > d.categories.length - 1 && (
                      <button
                        onClick={() => setShowAllCategories(false)}
                        className={`self-start rounded text-[13px] font-medium text-accent ${focusRing}`}
                      >
                        Show fewer
                      </button>
                    )}
                  </div>
                }
                tableHeading="Category"
                table={d.categories.map((s) => ({ label: s.name, amount: s.amount }))}
              />

              <ChartSection
                title={`Spending this ${period.kind}`}
                subtitle={`So far, against ${previousLabel}`}
                chart={
                  <ChartSlot height={176}>
                    <TrendChart points={trendPoints} kind={period.kind} previousName={previousLabel} onSelect={drillPoint} />
                  </ChartSlot>
                }
                tableHeading={period.kind === 'year' ? 'Month' : 'Day'}
                table={d.trend.filter((p) => p.amount > 0).map((p) => ({ label: p.tooltip, amount: p.amount }))}
              />

              {period.kind === 'month' && (
                <ChartSection
                  title="Calendar"
                  subtitle={thisMonthNow ? 'Darker days cost more. Dots show what’s still coming.' : 'Darker days cost more'}
                  chart={
                    <SpendingCalendar
                      year={period.start.getFullYear()}
                      month={period.start.getMonth()}
                      perDay={d.trend.map((p) => p.amount)}
                      todayIndex={thisMonthNow ? today.getDate() - 1 : -1}
                      markers={markers}
                      onSelect={drillPoint}
                    />
                  }
                  tableHeading="Day"
                  table={d.trend.filter((p) => p.amount > 0).map((p) => ({ label: p.tooltip, amount: p.amount }))}
                />
              )}
            </>
          ) : (
            <p className="card px-5 py-8 text-muted">
              No spending {phrase} yet. Tap <span className="font-semibold text-accent">+</span> or import your N26 export.
            </p>
          )}
        </div>

        {/* ---------------- Transactions column ---------------- */}
        <section className="card flex flex-col gap-2 self-start p-[18px] lg:sticky lg:top-6">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold">{isCurrent ? 'Recent' : `Latest ${phrase}`}</h2>
            {thisPeriod.rows && thisPeriod.rows.length > 0 && (
              <a href="#/transactions" className={`rounded text-[13px] font-medium text-accent ${focusRing}`}>
                See all
              </a>
            )}
          </div>
          {loading && <SkeletonRows count={5} />}
          {thisPeriod.rows && thisPeriod.rows.length === 0 && <p className="text-muted">No transactions {phrase}.</p>}
          {thisPeriod.rows && thisPeriod.rows.length > 0 && (
            <TransactionList rows={thisPeriod.rows.slice(0, RECENT_COUNT)} categories={categories} onOpen={onOpen} />
          )}
        </section>
      </div>

      {drill && (
        <DrillSheet
          title={drill.title}
          subtitle={drill.subtitle}
          entries={drill.entries}
          categories={categories}
          extra={drill.extra}
          onOpen={openEntry}
          onClose={() => setDrill(null)}
        />
      )}
    </div>
  )
}

export default Home
