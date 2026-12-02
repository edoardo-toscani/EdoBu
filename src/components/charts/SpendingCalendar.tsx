// The month as a calendar: each day shaded by how much I spent (darker = more).
// Days still to come show what's expected: a green dot for income, an amber dot
// for a subscription due. Tap a day to see its payments.
import { formatMoney } from '../../lib/format'
import { amountsHidden } from '../../lib/privacy'
import { focusRing } from '../ui'

export type DayMarker = { income?: { name: string; amount: number }[]; subscriptions?: { name: string; amount: number }[] }

type Props = {
  year: number
  month: number // 0 = January
  perDay: number[] // spending per day of the month (index 0 = the 1st)
  todayIndex: number // -1 when the whole month is in the past, or in the future
  markers: Map<number, DayMarker> // by day index
  onSelect: (index: number) => void
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const amber = 'var(--color-cat-4)'

/** "€12", "€1,2k": short enough for a small square */
function short(amount: number): string {
  if (amountsHidden()) return '' // "Hide amounts": the shading stays, the numbers go
  if (amount >= 1000) return `€${(amount / 1000).toFixed(1).replace('.', ',')}k`
  return `€${Math.round(amount)}`
}

function SpendingCalendar({ year, month, perDay, todayIndex, markers, onSelect }: Props) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7 // Monday first
  const highest = Math.max(...perDay, 1)
  const dateName = (i: number) => new Date(year, month, i + 1).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center" role="grid" aria-label="Spending per day">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="pb-0.5 text-[11px] font-medium text-muted" aria-hidden="true">
            {d}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`gap-${i}`} aria-hidden="true" />
        ))}
        {perDay.map((amount, i) => {
          const future = todayIndex >= 0 && i > todayIndex
          const marker = markers.get(i)
          // Shade grows with the amount; a gentle curve so small days still show
          const strength = amount > 0 ? Math.round(14 + 58 * Math.pow(amount / highest, 0.7)) : 0
          const label = [
            dateName(i),
            future ? 'still to come' : amount > 0 ? `spent ${formatMoney(amount)}` : 'nothing spent',
            ...(marker?.income ?? []).map((x) => `${x.name} ${formatMoney(x.amount)} expected`),
            ...(marker?.subscriptions ?? []).map((x) => `${x.name} ${formatMoney(x.amount)} due`),
          ].join(', ')
          return (
            <button
              key={i}
              onClick={() => onSelect(i)}
              aria-label={label}
              className={`press relative flex aspect-square flex-col justify-between rounded-[10px] p-1 text-left ${focusRing} ${
                i === todayIndex ? 'ring-2 ring-accent ring-inset' : ''
              } ${future ? 'border border-dashed border-line' : ''}`}
              style={{ background: strength ? `color-mix(in srgb, var(--color-accent) ${strength}%, var(--color-raised))` : future ? 'transparent' : 'var(--color-raised)' }}
            >
              <span className={`text-[11px] leading-none font-semibold ${future ? 'text-muted' : strength > 50 ? 'text-canvas' : 'text-fg/80'}`}>{i + 1}</span>
              {amount > 0 && (
                <span className={`truncate text-[10px] leading-none font-semibold ${strength > 50 ? 'text-canvas' : 'text-fg'}`}>{short(amount)}</span>
              )}
              {(marker?.income || marker?.subscriptions) && (
                <span className="absolute top-1 right-1 flex gap-0.5" aria-hidden="true">
                  {marker.income && <span className="size-1.5 rounded-full bg-positive" />}
                  {marker.subscriptions && <span className="size-1.5 rounded-full" style={{ background: amber }} />}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1">
          Less
          {[14, 32, 50, 72].map((s) => (
            <span key={s} className="size-2.5 rounded-[3px]" style={{ background: `color-mix(in srgb, var(--color-accent) ${s}%, var(--color-raised))` }} aria-hidden="true" />
          ))}
          More
        </span>
        {/* The dots only appear in the month I'm in */}
        {todayIndex >= 0 && (
          <>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-positive" aria-hidden="true" /> Income expected
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: amber }} aria-hidden="true" /> Subscription due
            </span>
          </>
        )}
      </div>
    </div>
  )
}

export default SpendingCalendar
