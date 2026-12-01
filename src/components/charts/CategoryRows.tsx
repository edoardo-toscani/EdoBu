// "Where it went": one row per category — icon badge, name, a thin bar in its
// group's hue, the amount and the number of payments. Largest first.
import type { Slice } from '../../lib/dashboard'
import { formatMoney } from '../../lib/format'
import CategoryBadge from '../CategoryBadge'

function CategoryRows({ slices }: { slices: Slice[] }) {
  const largest = Math.max(...slices.map((s) => s.amount))
  return (
    <ul className="flex flex-col gap-3">
      {slices.map((s, i) => (
        <li key={s.key} className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
          {s.key === 'other' ? <CategoryBadge category={undefined} size={36} /> : <CategoryBadge category={s.category} size={36} />}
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
        </li>
      ))}
    </ul>
  )
}

export default CategoryRows
