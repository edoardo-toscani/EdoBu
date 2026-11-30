// Home = the dashboard for one month: what's left, savings rate, comparison with
// last month, Needs/Fun/Fixed, where the money went, spending through the month,
// and that month's transactions. On a laptop: summary left, transactions right.
import { useState } from 'react'
import CategoryBars from '../components/charts/CategoryBars'
import ChartSection from '../components/charts/ChartSection'
import DailyChart from '../components/charts/DailyChart'
import GroupBar from '../components/charts/GroupBar'
import ErrorText from '../components/ErrorText'
import TransactionList from '../components/TransactionList'
import { focusRing } from '../components/ui'
import { GROUP_ORDER, buildDashboard, groupName } from '../lib/dashboard'
import { useMonthTransactions } from '../lib/data'
import { currentMonth, dayLabel, formatMoney, formatSigned, monthLabel, shiftMonth } from '../lib/format'
import type { Category, Transaction } from '../lib/types'
import { useCountUp } from '../lib/useCountUp'

type Props = { categories: Category[]; version: number; onEdit: (t: Transaction) => void }

const RECENT_COUNT = 8

const percent = (fraction: number) => `${Math.round(Math.abs(fraction) * 100)}%`

function Home({ categories, version, onEdit }: Props) {
  const [month, setMonth] = useState(currentMonth)
  const previousMonth = shiftMonth(month, -1)
  const thisMonth = useMonthTransactions(month, version)
  const lastMonth = useMonthTransactions(previousMonth, version)
  const d = buildDashboard(month, thisMonth.rows ?? [], lastMonth.rows ?? [], categories)
  const shownLeft = useCountUp(d.left)
  const overspent = d.left < 0
  const isCurrent = month.year === currentMonth().year && month.month === currentMonth().month
  const monthName = (m: typeof month) => new Date(m.year, m.month, 1).toLocaleDateString('en-GB', { month: 'long' })
  const hasSpending = d.moneyOut > 0

  const arrowClass = `flex size-10 items-center justify-center rounded-md text-xl text-ink hover:bg-grid/60 disabled:text-grid ${focusRing}`

  return (
    <div className="flex flex-col gap-6">
      {/* Month switcher */}
      <header className="flex items-center gap-2">
        <button onClick={() => setMonth(previousMonth)} aria-label="Previous month" className={arrowClass}>
          ‹
        </button>
        <h1 className="min-w-44 text-center text-2xl font-semibold" aria-live="polite">
          {monthLabel(month)}
        </h1>
        <button
          onClick={() => setMonth(shiftMonth(month, 1))}
          aria-label="Next month"
          disabled={isCurrent}
          className={arrowClass}
        >
          ›
        </button>
      </header>

      {(thisMonth.error || lastMonth.error) && (
        <ErrorText>
          Couldn't load transactions: {thisMonth.error || lastMonth.error}. Check your connection and reload the page.
        </ErrorText>
      )}

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        {/* ---------------- Summary column ---------------- */}
        <div className="flex flex-col gap-6">
          {/* The one bold moment: the big number on the squared grid */}
          <section className="squared rounded-lg border border-grid px-5 py-8">
            {/* No tabular figures here: they're for lining up columns, and make the comma look detached at this size */}
            <p className={`text-[56px] leading-none font-semibold ${overspent ? 'text-margin-red' : 'text-ink'}`}>
              {formatSigned(Math.round(shownLeft * 100) / 100)}
            </p>
            {overspent ? (
              <p className="mt-2 flex items-center gap-1 font-semibold text-margin-red">
                <span aria-hidden="true">⚠</span> Overspent {isCurrent ? 'this month' : `in ${monthName(month)}`}
              </p>
            ) : (
              <p className="mt-2 text-pencil">left {isCurrent ? 'this month' : `in ${monthName(month)}`}</p>
            )}
            <p className="mt-4 text-[13px] text-pencil">
              in {formatMoney(d.moneyIn)} · out {formatMoney(d.moneyOut)}
            </p>
          </section>

          {/* Savings rate and comparison with last month */}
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
              <dt className="text-[13px] text-pencil">
                Spending vs {d.comparison.samePoint ? `same day of ${monthName(previousMonth)}` : monthName(previousMonth)}
              </dt>
              {d.comparison.change === null ? (
                <dd className="text-pencil">Nothing to compare</dd>
              ) : Math.round(Math.abs(d.comparison.change) * 100) === 0 ? (
                <dd>
                  <span className="text-lg font-semibold">About the same</span>
                  <span className="money block text-[13px] text-pencil">{formatMoney(d.comparison.previous)} then</span>
                </dd>
              ) : (
                <dd>
                  <span className="money text-lg font-semibold">
                    <span aria-hidden="true">{d.comparison.change <= 0 ? '↓ ' : '↑ '}</span>
                    {percent(d.comparison.change)}
                  </span>
                  <span className="block text-[13px] text-pencil">
                    {d.comparison.change <= 0 ? 'less' : 'more'} ({formatMoney(d.comparison.previous)} then)
                  </span>
                </dd>
              )}
            </div>
          </dl>

          {hasSpending ? (
            <>
              <ChartSection
                title="Needs, fun and fixed"
                chart={<GroupBar groups={d.groups} />}
                tableHeading="Group"
                table={GROUP_ORDER.filter((g) => d.groups[g] > 0).map((g) => ({
                  label: groupName(g),
                  amount: d.groups[g],
                  extra: `${Math.round((d.groups[g] / d.moneyOut) * 100)}%`,
                }))}
              />

              <ChartSection
                title="Where it went"
                subtitle={
                  d.uncategorized > 0 && (
                    <>
                      Plus {formatMoney(d.uncategorized)} Uncategorized.{' '}
                      <a href="#/transactions" className={`rounded text-ink underline underline-offset-4 ${focusRing}`}>
                        Sort it
                      </a>
                    </>
                  )
                }
                chart={<CategoryBars slices={d.categories} />}
                tableHeading="Category"
                table={d.categories.map((s) => ({ label: s.name, amount: s.amount }))}
              />

              <ChartSection
                title="Spending through the month"
                chart={<DailyChart daily={d.daily} month={month} />}
                tableHeading="Day"
                table={d.daily
                  .filter((day) => day.amount > 0)
                  .map((day) => ({
                    label: dayLabel(`${month.year}-${String(month.month + 1).padStart(2, '0')}-${String(day.day).padStart(2, '0')}`),
                    amount: day.amount,
                  }))}
              />
            </>
          ) : (
            thisMonth.rows && (
              <p className="squared rounded-lg border border-grid px-5 py-8 text-pencil">
                No spending in {monthName(month)} yet. Tap <span className="font-semibold text-ink">+ Add</span> or import your N26
                export.
              </p>
            )
          )}
        </div>

        {/* ---------------- Transactions column ---------------- */}
        <section className="flex flex-col gap-3 lg:border-l lg:border-grid lg:pl-10">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">{isCurrent ? 'Recent' : `In ${monthName(month)}`}</h2>
            {thisMonth.rows && thisMonth.rows.length > 0 && (
              <a href="#/transactions" className={`rounded text-ink ${focusRing}`}>
                See all
              </a>
            )}
          </div>
          {thisMonth.rows && thisMonth.rows.length === 0 && (
            <p className="text-pencil">No transactions in {monthName(month)}.</p>
          )}
          {thisMonth.rows && thisMonth.rows.length > 0 && (
            <TransactionList rows={thisMonth.rows.slice(0, RECENT_COUNT)} categories={categories} onEdit={onEdit} />
          )}
        </section>
      </div>
    </div>
  )
}

export default Home
