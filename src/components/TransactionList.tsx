// A list of transactions grouped by day ("Today", "Yesterday", …). Tap a row to edit it.
import { categoryColour } from '../lib/categories'
import { dayLabel, formatTransactionAmount } from '../lib/format'
import type { Category, Transaction } from '../lib/types'

type Props = {
  rows: Transaction[] // already sorted newest first
  categories: Category[]
  onEdit: (t: Transaction) => void
}

function TransactionList({ rows, categories, onEdit }: Props) {
  const categoryById = new Map(categories.map((c) => [c.id, c]))

  // Group consecutive rows that share a date
  const days: { date: string; rows: Transaction[] }[] = []
  for (const t of rows) {
    const last = days[days.length - 1]
    if (last && last.date === t.date) last.rows.push(t)
    else days.push({ date: t.date, rows: [t] })
  }

  return (
    <div className="flex flex-col gap-4">
      {days.map((day) => (
        <section key={day.date}>
          <h3 className="border-b border-grid pb-1 text-[13px] text-pencil">{dayLabel(day.date)}</h3>
          <ul>
            {day.rows.map((t) => {
              const isSplit = t.splits.length > 0
              const firstId = isSplit ? t.splits[0].category_id : t.category_id
              const category = firstId ? categoryById.get(firstId) : undefined
              // A split names its parts' categories (each once): "Split · Gifts + Gaming"
              const partNames = [...new Set(t.splits.map((s) => (s.category_id && categoryById.get(s.category_id)?.name) || 'Uncategorized'))]
              const categoryName = isSplit ? `Split · ${partNames.join(' + ')}` : (category?.name ?? 'Uncategorized')
              // My note first; for imported ones the shop/person name reads better than the full bank text
              const title = t.note || t.merchant || t.description || categoryName
              return (
                <li key={t.id}>
                  <button
                    onClick={() => onEdit(t)}
                    className="flex w-full items-center gap-3 rounded-md py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
                  >
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{ backgroundColor: categoryColour(category) }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{title}</span>
                      {title !== categoryName && (
                        <span className="block truncate text-[13px] text-pencil">{categoryName}</span>
                      )}
                    </span>
                    <span className="money shrink-0 font-semibold">{formatTransactionAmount(t.amount, t.direction)}</span>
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
