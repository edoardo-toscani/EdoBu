// Home, the month I'm in: where the month is heading, and how much I can spend
// per day from now on. Tap "How it's worked out" to see the sum.
import { useState } from 'react'
import { ChevronDownIcon } from '@heroicons/react/24/outline'
import type { Forecast } from '../lib/forecast'
import { formatMoney, formatSigned } from '../lib/format'
import { maskPercent } from '../lib/privacy'
import { focusRing } from './ui'

type Props = { forecast: Forecast; monthEnd: string; goal: number | null; moneyIn: number; spentSoFar: number }

function ForecastCard({ forecast: f, monthEnd, goal, moneyIn, spentSoFar }: Props) {
  const [open, setOpen] = useState(false)
  const short = f.projectedLeft < 0
  const goalText = goal ? ` and still save ${maskPercent(`${Math.round(goal * 100)}%`)}` : ''

  return (
    <section className="card flex flex-col gap-3 p-[18px]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Forecast for {monthEnd}</h2>
          <p className="text-[13px] text-muted">At your usual pace{f.upcoming.length ? ', with subscriptions still due' : ''}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[14px] bg-raised px-3 py-2.5">
          <p className="text-[11px] text-muted">{short ? 'Likely short by' : 'Likely left'}</p>
          <p className={`text-[22px] font-bold tracking-tight ${short ? 'text-danger' : ''}`}>
            {short && <span aria-hidden="true">⚠ </span>}≈ {formatMoney(Math.abs(f.projectedLeft))}
          </p>
        </div>
        <div className="rounded-[14px] bg-raised px-3 py-2.5">
          <p className="text-[11px] text-muted">Safe to spend</p>
          <p className="text-[22px] font-bold tracking-tight">
            {formatMoney(f.safePerDay)}
            <span className="text-[13px] font-semibold text-muted"> /day</span>
          </p>
        </div>
      </div>
      <p className="text-[13px] text-muted">
        {f.safePerDay > 0
          ? `Spend up to ${formatMoney(f.safePerDay)} a day until ${monthEnd}${goalText}.`
          : goal
            ? `No room left this month if you want to save ${maskPercent(`${Math.round(goal * 100)}%`)}.`
            : 'No room left this month: spending is already at your income.'}
      </p>

      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={`flex items-center gap-1 self-start rounded text-[13px] font-medium text-accent ${focusRing}`}
      >
        How it’s worked out
        <ChevronDownIcon className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <dl className="flex flex-col gap-1.5 border-t border-line pt-3 text-[13px]">
          <Line label="Money in so far" value={formatMoney(moneyIn, '+')} />
          {f.pendingItems.map((s) => (
            <Line key={s.entry.id} label={`${s.entry.name}, still expected`} value={formatMoney(s.remaining, '+')} />
          ))}
          <Line label="Spent so far" value={formatMoney(spentSoFar, '−')} />
          {f.upcoming.map((s) => (
            <Line key={s.name + s.date} label={`${s.name}, due ${Number(s.date.slice(8))}`} value={formatMoney(s.amount, '−')} />
          ))}
          <Line
            label={`Usual spending, ${f.daysLeft} ${f.daysLeft === 1 ? 'day' : 'days'} × ${formatMoney(f.dailyPace)}`}
            value={formatMoney(f.moreSpending - f.upcomingTotal, '−')}
          />
          <Line label={short ? 'Short at the end' : 'Left at the end'} value={formatSigned(f.projectedLeft)} bold />
          <p className="mt-1 text-xs text-muted">
            Usual spending is your daily average over the last 3 months, without subscriptions and one-off payments of €150 or more.
          </p>
        </dl>
      )}
    </section>
  )
}

function Line({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${bold ? 'border-t border-line pt-1.5 font-semibold' : ''}`}>
      <dt className={bold ? '' : 'text-muted'}>{label}</dt>
      <dd className="money whitespace-nowrap">{value}</dd>
    </div>
  )
}

export default ForecastCard
