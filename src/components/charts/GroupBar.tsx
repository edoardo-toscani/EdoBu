// My spending groups: one rounded bar split into parts, with a two-column legend of shares.
import type { GroupPart } from '../../lib/dashboard'

function GroupBar({ parts }: { parts: GroupPart[] }) {
  const total = parts.reduce((sum, p) => sum + p.amount, 0)
  const share = (amount: number) => Math.round((amount / total) * 100)

  return (
    <div className="flex flex-col gap-3">
      {/* The bar itself is decorative; the legend below says the same in words */}
      <div className="grow flex h-3 gap-[3px] overflow-hidden rounded-full" aria-hidden="true">
        {parts.map((p) => (
          <div key={p.key} style={{ flex: p.amount, backgroundColor: p.colour }} />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: p.colour }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            <span className="text-muted">{share(p.amount)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default GroupBar
