// Needs / Fun / Fixed: one bar split into parts, with a legend of shares.
import { GROUP_ORDER, groupColour, groupName, type Dashboard } from '../../lib/dashboard'

function GroupBar({ groups }: { groups: Dashboard['groups'] }) {
  const total = GROUP_ORDER.reduce((sum, g) => sum + groups[g], 0)
  const parts = GROUP_ORDER.filter((g) => groups[g] > 0)
  const share = (amount: number) => Math.round((amount / total) * 100)

  return (
    <div className="flex flex-col gap-3">
      {/* The bar itself is decorative; the legend below says the same in words */}
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        {parts.map((g) => (
          <div key={g} style={{ width: `${(groups[g] / total) * 100}%`, backgroundColor: groupColour(g) }} />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {parts.map((g) => (
          <li key={g} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: groupColour(g) }} aria-hidden="true" />
            <span className="flex-1">{groupName(g)}</span>
            <span className="money">{share(groups[g])}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default GroupBar
