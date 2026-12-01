// Plan -> Expected income: what I expect this month (arrived or still to come),
// the next months at a glance, and every entry (tap to edit).
import { useState } from 'react'
import { CheckCircleIcon, ClockIcon } from '@heroicons/react/24/outline'
import { expectedStatuses, expectedTotal, type ExpectedIncome } from '../lib/expectedIncome'
import { formatMoney } from '../lib/format'
import type { Transaction } from '../lib/types'
import { SkeletonRows } from './Skeleton'
import { rowButton, secondaryButton } from './ui'

type Props = {
  entries: ExpectedIncome[] | null
  monthRows: Transaction[] | null // this month's transactions
  onAdd: () => void
  onEdit: (entry: ExpectedIncome) => void
}

const UPCOMING_MONTHS = 6

const monthShort = (year: number, month: number) => new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'short' })
const monthLong = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`

/** "Dec 2026 only", "from Jan 2027", "Jan 2027 – Jun 2027" */
function when(entry: ExpectedIncome): string {
  if (entry.end_month === entry.start_month) return `${monthLong(entry.start_month)} only`
  if (!entry.end_month) return `from ${monthLong(entry.start_month)}`
  return `${monthLong(entry.start_month)} – ${monthLong(entry.end_month)}`
}

function ExpectedIncomeCard({ entries, monthRows, onAdd, onEdit }: Props) {
  const [now] = useState(() => new Date()) // fixed while the screen is open
  const year = now.getFullYear()
  const month = now.getMonth()
  const statuses = entries && monthRows ? expectedStatuses(entries, year, month, monthRows) : null
  const upcoming = Array.from({ length: UPCOMING_MONTHS }, (_, i) => {
    const d = new Date(year, month + 1 + i, 1)
    return { label: monthShort(d.getFullYear(), d.getMonth()), total: entries ? expectedTotal(entries, d.getFullYear(), d.getMonth()) : 0 }
  })
  const highest = Math.max(...upcoming.map((u) => u.total), 1)
  const ended = (e: ExpectedIncome) => e.end_month !== null && e.end_month < `${year}-${String(month + 1).padStart(2, '0')}-01`

  return (
    <section className="card flex flex-col gap-3 p-[18px]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Expected income</h2>
          <p className="text-[13px] text-muted">Money you know is coming. Home and the forecast count it.</p>
        </div>
        <button onClick={onAdd} className={secondaryButton}>
          Add
        </button>
      </div>

      {!entries && <SkeletonRows count={2} />}
      {entries?.length === 0 && <p className="text-muted">Nothing yet. Add your parents’ monthly support, or a salary.</p>}

      {/* This month */}
      {statuses && statuses.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {statuses.map((s) => (
            <li key={s.entry.id} className="flex items-center gap-3 rounded-[14px] bg-raised px-3 py-2.5">
              {s.remaining === 0 ? (
                <CheckCircleIcon className="size-5 shrink-0 text-positive" aria-hidden="true" />
              ) : (
                <ClockIcon className="size-5 shrink-0 text-accent" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{s.entry.name}</span>
                <span className="block text-[12px] text-muted">
                  {s.remaining === 0
                    ? 'Arrived this month'
                    : s.received > 0
                      ? `${formatMoney(s.received)} arrived, ${formatMoney(s.remaining)} to come`
                      : `Expected around the ${ordinal(Number(s.due.slice(8)))}`}
                </span>
              </span>
              <span className={`money text-[15px] font-semibold ${s.remaining === 0 ? 'text-positive' : ''}`}>
                {formatMoney(s.entry.amount, '+')}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* The next months at a glance */}
      {entries && entries.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium text-muted">Coming months</p>
          <div className="grid grid-cols-6 items-end gap-1.5" role="list">
            {upcoming.map((u, i) => (
              <div key={i} role="listitem" className="flex flex-col items-center gap-1">
                <span className="text-[11px] font-semibold">{u.total ? formatMoney(u.total).replace(',00', '') : '—'}</span>
                <span className="flex h-10 w-full items-end rounded-md bg-raised">
                  <span className="w-full rounded-md bg-positive/60" style={{ height: `${(u.total / highest) * 100}%` }} aria-hidden="true" />
                </span>
                <span className="text-[11px] text-muted">{u.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Every entry, tap to edit */}
      {entries && entries.length > 0 && (
        <ul className="border-t border-line pt-1">
          {entries.map((e) => (
            <li key={e.id}>
              <button onClick={() => onEdit(e)} className={`${rowButton} ${ended(e) ? 'opacity-55' : ''}`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{e.name}</span>
                  <span className="block text-[12px] text-muted">
                    Around the {ordinal(e.day_of_month)} · {when(e)}
                    {ended(e) ? ' · ended' : ''}
                  </span>
                </span>
                <span className="money text-[14px] font-semibold">{formatMoney(e.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default ExpectedIncomeCard
