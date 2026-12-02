// My spending groups: one rounded bar split into parts, with a two-column legend of
// shares. Tap a part or a legend item to open that group (the others dim).
import type { GroupPart } from '../../lib/dashboard'
import { maskPercent } from '../../lib/privacy'
import { focusRing } from '../ui'

type Props = { parts: GroupPart[]; selected?: string | null; onSelect?: (key: string) => void }

function GroupBar({ parts, selected, onSelect }: Props) {
  const total = parts.reduce((sum, p) => sum + p.amount, 0)
  const share = (amount: number) => Math.round((amount / total) * 100)
  const dim = (key: string) => (selected && selected !== key ? 'opacity-30' : '')

  return (
    <div className="flex flex-col gap-3">
      {/* The bar: each part is tappable (the legend below says the same in words) */}
      <div className="grow flex h-3 gap-[3px] overflow-hidden rounded-full">
        {parts.map((p) => (
          <button
            key={p.key}
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => onSelect?.(p.key)}
            className={`transition-opacity ${dim(p.key)}`}
            style={{ flex: p.amount, backgroundColor: p.colour }}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-2 gap-y-1 text-[13px]">
        {parts.map((p) => (
          <li key={p.key}>
            <button
              onClick={() => onSelect?.(p.key)}
              aria-pressed={selected === p.key}
              className={`press flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-opacity aria-pressed:bg-raised ${dim(p.key)} ${focusRing}`}
            >
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: p.colour }} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <span className="text-muted">{maskPercent(`${share(p.amount)}%`)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default GroupBar
