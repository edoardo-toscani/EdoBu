// A list of transactions grouped by day ("Today", "Yesterday", …). Tap a row to edit it.
// Each row: category icon badge, shop or note, category, amount (money in in green).
import { dayLabel, formatMoney, formatTransactionAmount } from '../lib/format'
import type { Category, Transaction } from '../lib/types'
import CategoryBadge from './CategoryBadge'
import { rowButton } from './ui'

type Props = {
  rows: Transaction[] // already sorted newest first
  categories: Category[]
  onOpen: (t: Transaction) => void
}

function TransactionList({ rows, categories, onOpen }: Props) {
  const categoryById = new Map(categories.map((c) => [c.id, c]))

  // Group consecutive rows that share a date
  const days: { date: string; rows: Transaction[] }[] = []
  for (const t of rows) {
    const last = days[days.length - 1]
    if (last && last.date === t.date) last.rows.push(t)
    else days.push({ date: t.date, rows: [t] })
  }

  return (
    <div className="flex flex-col gap-2">
      {days.map((day) => (
        <section key={day.date}>
          <h3 className="mt-1 text-xs font-medium text-muted">{dayLabel(day.date)}</h3>
          <ul className="divide-y divide-line">
            {day.rows.map((t) => {
              const isSplit = t.splits.length > 0
              const firstId = isSplit ? t.splits[0].category_id : t.category_id
              const category = firstId ? categoryById.get(firstId) : undefined
              // A split names its parts' categories (each once): "Split · Gifts + Gaming"
              const partNames = [
                ...new Set(t.splits.map((s) => (s.category_id && categoryById.get(s.category_id)?.name) || 'Uncategorized')),
              ]
              const categoryName = isSplit ? `Split · ${partNames.join(' + ')}` : (category?.name ?? 'Uncategorized')
              // My note first; for imported ones the shop/person name reads better than the full bank text
              const title = t.note || t.merchant || t.description || categoryName
              // Paybacks: "€45 paid back" on a payment, "Payback" on the money that came in
              const backCents = Math.round((t.direction === 'out' ? t.paid_back : t.paying_back) * 100)
              const backNote =
                backCents <= 0
                  ? ''
                  : t.direction === 'out'
                    ? backCents >= Math.round(t.amount * 100)
                      ? 'Paid back'
                      : `${formatMoney(backCents / 100)} paid back`
                    : 'Payback'
              return (
                <li key={t.id}>
                  <button onClick={() => onOpen(t)} className={rowButton}>
                    <CategoryBadge category={category} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{title}</span>
                      {(title !== categoryName || backNote) && (
                        <span className="block truncate text-xs text-muted">
                          {title !== categoryName ? categoryName : ''}
                          {backNote && (
                            <span className="text-positive">
                              {title !== categoryName ? ' · ' : ''}
                              {backNote}
                            </span>
                          )}
                        </span>
                      )}
                    </span>
                    <span className={`money shrink-0 text-sm font-semibold ${t.direction === 'in' ? 'text-positive' : ''}`}>
                      {formatTransactionAmount(t.amount, t.direction)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}

export default TransactionList
