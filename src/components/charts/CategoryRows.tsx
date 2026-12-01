// "Where it went": one row per category — icon badge, name, a thin bar in its
// group's hue, the amount and the number of payments. Largest first.
// Each row is a button: tap it to see that category's payments.
import type { Slice } from '../../lib/dashboard'
import { formatMoney } from '../../lib/format'
import CategoryBadge from '../CategoryBadge'
import { rowButton } from '../ui'

type Props = { slices: Slice[]; onSelect?: (slice: Slice) => void }

function CategoryRows({ slices, onSelect }: Props) {
  const largest = Math.max(...slices.map((s) => s.amount))
  return (
    <ul className="-my-1 flex flex-col">
      {slices.map((s, i) => (
        <li key={s.key}>
          <button onClick={() => onSelect?.(s)} className={`${rowButton} grid! grid-cols-[auto_1fr_auto_auto]`}>
            <CategoryBadge category={s.key === 'other' ? undefined : s.category} size={36} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{s.name}</p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[.06]">
                <div
                  className="grow h-full rounded-full"
                  style={{ width: `${(s.amount / largest) * 100}%`, background: s.colour, animationDelay: `${i * 40}ms` }}
                />
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold">{formatMoney(s.amount)}</p>
              <p className="text-[11px] font-medium text-muted">
                {s.count} {s.count === 1 ? 'payment' : 'payments'}
              </p>
            </div>
            <span className="text-muted" aria-hidden="true">
              ›
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export default CategoryRows
