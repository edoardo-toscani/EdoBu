// A list of budgets with this month's progress: name, "€62 of €80", a bar, and how much
// is left. Close to the limit (90%+) turns amber; over the limit turns red, always with
// words and an icon, never colour alone (DESIGN.md).
import type { BudgetStatus } from '../lib/budgets'
import { formatMoney } from '../lib/format'
import CategoryBadge from './CategoryBadge'
import { rowButton } from './ui'

type Props = { statuses: BudgetStatus[]; onSelect?: (status: BudgetStatus) => void }

const AMBER = 'var(--color-cat-4)'

function BudgetRows({ statuses, onSelect }: Props) {
  return (
    <ul className="-my-1 flex flex-col">
      {statuses.map((s, i) => {
        const barColour = s.state === 'over' ? 'var(--color-danger)' : s.state === 'close' ? AMBER : s.colour
        const left = s.budget.amount - s.spent
        return (
          <li key={s.budget.id}>
            <button onClick={() => onSelect?.(s)} className={`${rowButton} grid! grid-cols-[auto_1fr_auto]`}>
              {s.category ? (
                <CategoryBadge category={s.category} size={36} />
              ) : (
                <span
                  className="size-9 shrink-0 rounded-xl"
                  style={{ background: `linear-gradient(135deg, ${s.colour}, color-mix(in srgb, ${s.colour} 45%, transparent))` }}
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <p className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{s.name}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {formatMoney(s.spent)} of {formatMoney(s.budget.amount)}
                  </span>
                </p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[.06]">
                  <div
                    className="grow h-full rounded-full"
                    style={{ width: `${Math.min(1, s.share) * 100}%`, background: barColour, animationDelay: `${i * 40}ms` }}
                  />
                </div>
                <p
                  className={`mt-1 text-[11px] font-medium ${s.state === 'over' ? 'text-danger' : s.state === 'close' ? 'text-[color:var(--color-cat-4)]' : 'text-muted'}`}
                >
                  {s.state === 'over' ? (
                    <>
                      <span aria-hidden="true">⚠ </span>
                      {formatMoney(-left)} over
                    </>
                  ) : s.state === 'close' ? (
                    `Almost at limit · ${formatMoney(left)} left`
                  ) : (
                    `${formatMoney(left)} left`
                  )}
                </p>
              </div>
              <span className="text-muted" aria-hidden="true">
                ›
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export default BudgetRows
