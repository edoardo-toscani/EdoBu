// Cash flow as a flow diagram (a "Sankey"): money in on the left, flowing through
// the middle into my groups and what's left on the right. Band thickness = amount.
// Drawn by hand in SVG (no chart library), so it matches the Midnight look.
// Tap a group on the right to open it.
import type { CashFlow, FlowNode } from '../../lib/cashflow'
import { formatMoney } from '../../lib/format'

type Props = { flow: CashFlow; onSelect?: (key: string) => void }

const W = 340 // drawing width; the SVG scales to the card
const BAR = 7 // node bar thickness
const MID = (W - BAR) / 2 // the middle "money in" bar
const SLOT = 30 // minimum vertical room per node, so labels never overlap
const GAP = 6

/** Long names would run into the middle: "Shared with girlfriend (rec…" */
const fit = (name: string, max = 22) => (name.length > max ? `${name.slice(0, max - 1).trimEnd()}…` : name)

type Placed = FlowNode & { y: number; h: number; slotTop: number; slotH: number }

/** Stacks nodes top to bottom: each band as thick as its share, each slot tall enough for a label. */
function place(nodes: FlowNode[], scale: number): { placed: Placed[]; height: number } {
  let y = 0
  const placed = nodes.map((n) => {
    const h = Math.max(2, n.amount * scale)
    const slotH = Math.max(h, SLOT)
    const p = { ...n, h, slotTop: y, slotH, y: y + (slotH - h) / 2 }
    y += slotH + GAP
    return p
  })
  return { placed, height: y - GAP }
}

/** A ribbon between two vertical spans */
function ribbon(x0: number, y0: number, x1: number, y1: number, h: number): string {
  const mx = (x0 + x1) / 2
  return `M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1} L${x1},${y1 + h} C${mx},${y1 + h} ${mx},${y0 + h} ${x0},${y0 + h} Z`
}

function CashFlowChart({ flow, onSelect }: Props) {
  const most = Math.max(flow.sources.length, flow.targets.length)
  const bandRoom = Math.max(120, most * 26) // total band thickness
  const scale = bandRoom / Math.max(flow.total, 0.01)
  const left = place(flow.sources, scale)
  const right = place(flow.targets, scale)
  const midH = flow.total * scale
  const height = Math.max(left.height, right.height, midH)
  const midTop = (height - midH) / 2

  // Where each band enters/leaves the middle bar, in order
  const midOffsets = (nodes: Placed[]) => nodes.map((_, i) => midTop + nodes.slice(0, i).reduce((sum, m) => sum + m.h, 0))
  const inAt = midOffsets(left.placed)
  const outAt = midOffsets(right.placed)
  const label = (n: Placed) => `${n.name} ${formatMoney(n.amount)}`

  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label="Cash flow: money in on the left, where it went on the right">
        <defs>
          <pattern id="expected-stripes" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="var(--color-positive)" fillOpacity="0.12" />
            <rect width="2.5" height="6" fill="var(--color-positive)" fillOpacity="0.35" />
          </pattern>
        </defs>

        {/* Bands: left nodes -> middle */}
        {left.placed.map((n, i) => {
          const d = ribbon(BAR, n.y, MID, inAt[i], n.h)
          return <path key={n.key} d={d} fill={n.kind === 'expected' ? 'url(#expected-stripes)' : n.colour} fillOpacity={n.kind === 'expected' ? 1 : 0.22} />
        })}
        {/* Bands: middle -> right nodes */}
        {right.placed.map((n, i) => {
          const d = ribbon(MID + BAR, outAt[i], W - BAR, n.y, n.h)
          return (
            <path
              key={n.key}
              d={d}
              fill={n.colour}
              fillOpacity={0.3}
              className={onSelect && n.kind === 'group' ? 'cursor-pointer' : ''}
              onClick={() => n.kind === 'group' && onSelect?.(n.key)}
            />
          )
        })}

        {/* Node bars */}
        {left.placed.map((n) => (
          <rect key={n.key} x={0} y={n.y} width={BAR} height={n.h} rx={2} fill={n.colour} fillOpacity={n.kind === 'expected' ? 0.45 : 1} />
        ))}
        <rect x={MID} y={midTop} width={BAR} height={midH} rx={2} fill="var(--color-fg)" fillOpacity={0.85} />
        {right.placed.map((n) => (
          <rect key={n.key} x={W - BAR} y={n.y} width={BAR} height={n.h} rx={2} fill={n.colour} />
        ))}

        {/* Labels, with a dark outline so they stay readable over the bands */}
        <g fontSize="11" fontWeight={600} style={{ paintOrder: 'stroke' }} stroke="var(--color-surface)" strokeWidth={3} strokeLinejoin="round">
          {left.placed.map((n) => (
            <text key={n.key} x={BAR + 6} y={n.slotTop + n.slotH / 2 - 6} dominantBaseline="middle" fill="var(--color-fg)">
              <tspan>{fit(n.name)}</tspan>
              <tspan x={BAR + 6} dy="13" fontWeight={500} fill="var(--color-muted)">
                {formatMoney(n.amount)}
              </tspan>
            </text>
          ))}
          {right.placed.map((n) => (
            <text
              key={n.key}
              x={W - BAR - 6}
              y={n.slotTop + n.slotH / 2 - 6}
              textAnchor="end"
              dominantBaseline="middle"
              fill="var(--color-fg)"
              className={onSelect && n.kind === 'group' ? 'cursor-pointer' : ''}
              onClick={() => n.kind === 'group' && onSelect?.(n.key)}
            >
              <tspan>{fit(n.name)}</tspan>
              <tspan x={W - BAR - 6} dy="13" fontWeight={500} fill="var(--color-muted)">
                {formatMoney(n.amount)}
              </tspan>
            </text>
          ))}
        </g>
      </svg>
      {/* The same in words, for screen readers */}
      <figcaption className="sr-only">
        Money in: {left.placed.map(label).join(', ')}. Went to: {right.placed.map(label).join(', ')}.
      </figcaption>
    </figure>
  )
}

export default CashFlowChart
