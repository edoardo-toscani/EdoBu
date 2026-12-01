// Home = the dashboard for one week, month or year: what's left, savings rate,
// comparison with the previous period, Needs/Fun/Fixed, where the money went,
// spending over the period, and its transactions. On a laptop: two columns.
import { Suspense, lazy, useState, type ReactNode } from 'react'
import ChartSection from '../components/charts/ChartSection'
import GroupBar from '../components/charts/GroupBar'
import ErrorText from '../components/ErrorText'
import TransactionList from '../components/TransactionList'
import { focusRing } from '../components/ui'
import { buildDashboard } from '../lib/dashboard'
import { useRangeTransactions } from '../lib/data'
import { formatMoney, formatSigned } from '../lib/format'
import {
  KIND_LABELS,
  moveDate,
  PERIOD_KINDS,
  isCurrentPeriod,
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
import { useCountUp } from '../lib/useCountUp'

// The chart library is big, so these two charts load separately, after the screen
// is already showing: the app opens faster, and the charts appear a moment later.
const CategoryBars = lazy(() => import('../components/charts/CategoryBars'))
const TrendChart = lazy(() => import('../components/charts/TrendChart'))

/** Holds the space while a chart loads, so the page doesn't jump. */
function ChartSlot({ height, children }: { height: number; children: ReactNode }) {
  return <Suspense fallback={<div style={{ height }} aria-hidden="true" />}>{children}</Suspense>
}

type Props = { categories: Category[]; groups: Group[]; version: number; onEdit: (t: Transaction) => void }

const RECENT_COUNT = 8

/** 0.31 -> "31%". Small changes keep one decimal, so it never says just "0%": 0.004 -> "0,4%". */
const percent = (fraction: number) => {
  const value = Math.abs(fraction) * 100
  return value < 9.95 && Math.round(value) !== value
    ? `${value.toFixed(1).replace('.', ',')}%`
    : `${Math.round(value)}%`
}

function Home({ categories, groups, version, onEdit }: Props) {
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

  const d = buildDashboard(period, thisPeriod.rows ?? [], lastPeriod.rows ?? [], categories, groups)
  // Income arrives once or twice a month, so most weeks have none: "left" would
  // show red every week. A week's big number is what I spent instead.
  const showSpent = period.kind === 'week'
  const shownAmount = useCountUp(showSpent ? d.moneyOut : d.left)
  const overspent = !showSpent && d.left < 0
  const isCurrent = isCurrentPeriod(period)
  const phrase = periodPhrase(period)

  function changeKind(next: PeriodKind) {
    rememberKind(next)
    setKind(next)
  }

  /** ‹ › move the anchor by one period: a year back from May 2026 is May 2025 */
  function move(by: number) {
    setAnchor(moveDate(anchor, kind, by))
  }

  const arrowClass = `flex size-10 items-center justify-center rounded-md text-xl text-ink hover:bg-grid/60 disabled:text-grid ${focusRing}`

  return (
    <div className="flex flex-col gap-6">
      {/* Week · Month · Year */}
      <div role="radiogroup" aria-label="Period" className="grid max-w-sm grid-cols-3 gap-1 rounded-md border border-grid p-1">
        {PERIOD_KINDS.map((kind) => (
          <button
            key={kind}
            role="radio"
            aria-checked={period.kind === kind}
            onClick={() => changeKind(kind)}
            className={`rounded py-1.5 text-sm font-semibold text-pencil aria-checked:bg-ink aria-checked:text-paper ${focusRing}`}
          >
            {KIND_LABELS[kind]}
          </button>
        ))}
      </div>

      {/* ‹ period › */}
      <header className="-mt-2 flex items-center gap-2">
        <button onClick={() => move(-1)} aria-label={`Previous ${period.kind}`} className={arrowClass}>
          ‹
        </button>
        <h1 className="min-w-44 text-center text-2xl font-semibold" aria-live="polite">
          {periodLabel(period)}
        </h1>
        <button
          onClick={() => move(1)}
          aria-label={`Next ${period.kind}`}
          disabled={isCurrent}
          className={arrowClass}
        >
          ›
        </button>
        {!isCurrent && (
          <button
            onClick={() => setAnchor(new Date())}
            className={`ml-auto rounded px-2 py-1 text-sm text-ink underline-offset-4 hover:underline ${focusRing}`}
          >
            This {period.kind}
          </button>
        )}
      </header>

      {(thisPeriod.error || lastPeriod.error) && (
        <ErrorText>
          Couldn't load transactions: {thisPeriod.error || lastPeriod.error}. Check your connection and reload the page.
        </ErrorText>
      )}

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        {/* ---------------- Summary column ---------------- */}
        <div className="flex flex-col gap-6">
          {/* The one bold moment: the big number on the squared grid */}
          <section className="squared rounded-lg border border-grid px-5 py-8">
            {/* No tabular figures here: they're for lining up columns, and make the comma look detached at this size */}
            <p className={`text-[56px] leading-none font-semibold ${overspent ? 'text-margin-red' : 'text-ink'}`}>
              {formatSigned(Math.round(shownAmount * 100) / 100)}
            </p>
            {overspent ? (
              <p className="mt-2 flex items-center gap-1 font-semibold text-margin-red">
                <span aria-hidden="true">⚠</span> Overspent {phrase}
              </p>
            ) : (
              <p className="mt-2 text-pencil">
                {showSpent ? 'spent' : 'left'} {phrase}
              </p>
            )}
            <p className="mt-4 text-[13px] text-pencil">
              in {formatMoney(d.moneyIn)} · out {formatMoney(d.moneyOut)}
            </p>
          </section>

          {/* Savings rate and comparison with the previous period */}
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="text-[13px] text-pencil">Savings rate</dt>
              {d.savingsRate === null ? (
                <dd className="text-pencil">No income yet</dd>
              ) : d.savingsRate >= 0 ? (
                <dd>
                  <span className="money text-lg font-semibold">{percent(d.savingsRate)}</span>
                  <span className="block text-[13px] text-pencil">of income saved</span>
                </dd>
              ) : (
                <dd className="text-margin-red">
                  <span className="money text-lg font-semibold">
                    <span aria-hidden="true">⚠ </span>
                    {percent(d.savingsRate)}
                  </span>
                  <span className="block text-[13px]">more spent than earned</span>
                </dd>
              )}
            </div>
            <div>
              <dt className="text-[13px] text-pencil">Spending vs {previousName(period, d.comparison.samePoint)}</dt>
              {d.comparison.change === null ? (
                <dd className="text-pencil">Nothing to compare</dd>
              ) : (
                <dd>
                  <span className="money text-lg font-semibold">
                    <span aria-hidden="true">{d.comparison.change < 0 ? '↓ ' : '↑ '}</span>
                    {percent(d.comparison.change)}
                  </span>
                  <span className="block text-[13px] text-pencil">
                    {d.comparison.change < 0 ? 'less' : 'more'} ({formatMoney(d.comparison.previous)} then)
                  </span>
                </dd>
              )}
            </div>
          </dl>

          {d.moneyOut > 0 ? (
            <>
              <ChartSection
                title="By group"
                subtitle={
                  d.uncategorized > 0 && (
                    <>
                      {formatMoney(d.uncategorized)} not sorted yet.{' '}
                      <a href="#/transactions" className={`rounded text-ink underline underline-offset-4 ${focusRing}`}>
                        Sort it
                      </a>
                    </>
                  )
                }
                chart={<GroupBar parts={d.groups} />}
                tableHeading="Group"
                table={d.groups.map((g) => ({
                  label: g.name,
                  amount: g.amount,
                  extra: `${Math.round((g.amount / d.moneyOut) * 100)}%`,
                }))}
              />

              <ChartSection
                title="Where it went"
                chart={
                  <ChartSlot height={d.categories.length * 34}>
                    <CategoryBars slices={d.categories} />
                  </ChartSlot>
                }
                tableHeading="Category"
                table={d.categories.map((s) => ({ label: s.name, amount: s.amount }))}
              />

              <ChartSection
                title={`Spending through the ${period.kind}`}
                chart={
                  <ChartSlot height={170}>
                    <TrendChart points={d.trend} kind={period.kind} />
                  </ChartSlot>
                }
                tableHeading={period.kind === 'year' ? 'Month' : 'Day'}
                table={d.trend.filter((p) => p.amount > 0).map((p) => ({ label: p.tooltip, amount: p.amount }))}
              />
            </>
          ) : (
            thisPeriod.rows && (
              <p className="squared rounded-lg border border-grid px-5 py-8 text-pencil">
                No spending {phrase} yet. Tap <span className="font-semibold text-ink">+ Add</span> or import your N26 export.
              </p>
            )
          )}
        </div>

        {/* ---------------- Transactions column ---------------- */}
        <section className="flex flex-col gap-3 lg:border-l lg:border-grid lg:pl-10">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">{isCurrent ? 'Recent' : `Latest ${phrase}`}</h2>
            {thisPeriod.rows && thisPeriod.rows.length > 0 && (
              <a href="#/transactions" className={`rounded text-ink ${focusRing}`}>
                See all
              </a>
            )}
          </div>
          {thisPeriod.rows && thisPeriod.rows.length === 0 && <p className="text-pencil">No transactions {phrase}.</p>}
          {thisPeriod.rows && thisPeriod.rows.length > 0 && (
            <TransactionList rows={thisPeriod.rows.slice(0, RECENT_COUNT)} categories={categories} onEdit={onEdit} />
          )}
        </section>
      </div>
    </div>
  )
}

export default Home
