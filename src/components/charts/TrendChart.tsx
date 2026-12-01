// Spending over the period as a running total: "spent so far" (solid line with a
// soft fill) against the previous period at the same point (dashed). Hover to see
// both values; tap (or click) a day/month to see what was spent then. For the
// month I'm in, a dotted line continues from today to where spending is likely to end.
import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TrendPoint } from '../../lib/dashboard'
import { formatMoney } from '../../lib/format'
import type { PeriodKind } from '../../lib/period'

const axisText = { fill: 'var(--color-muted)', fontSize: 11 }
const MARGIN = 6 // px of space left and right of the plotted line

/** Which labels to show under the chart, so they never crowd */
function tickIndexes(kind: PeriodKind, count: number): number[] {
  if (kind === 'month') return [0, 7, 14, 21, 28].filter((i) => i < count) // 1, 8, 15, 22, 29
  return Array.from({ length: count }, (_, i) => i) // every day of a week, every month of a year
}

type Props = { points: TrendPoint[]; kind: PeriodKind; previousName: string; onSelect?: (index: number) => void }

function TrendChart({ points, kind, previousName, onSelect }: Props) {
  const now = [...points].reverse().find((p) => p.soFar !== null)?.soFar ?? 0
  const before = points.at(-1)?.previousSoFar ?? 0
  const projected = points.at(-1)?.forecast ?? null

  return (
    <div>
      {/* Which day (or month) was tapped: worked out from where the tap landed across the chart */}
      <div
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const share = (e.clientX - box.left - MARGIN) / (box.width - 2 * MARGIN) // 0 = first day, 1 = last
          const index = Math.round(Math.min(1, Math.max(0, share)) * (points.length - 1))
          onSelect?.(index)
        }}
      >
        <ResponsiveContainer width="100%" height={150}>
          <AreaChart data={points} margin={{ top: 10, right: MARGIN, bottom: 0, left: MARGIN }} className="cursor-pointer">
            <defs>
              <linearGradient id="soFarFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--color-accent)" stopOpacity={0.32} />
                <stop offset="1" stopColor="var(--color-accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis
              dataKey="index"
              ticks={tickIndexes(kind, points.length)}
              tickFormatter={(i: number) => points[i]?.label ?? ''}
              interval={0}
              tickLine={false}
              axisLine={false}
              tick={axisText}
            />
            <YAxis hide domain={[0, 'dataMax']} />
            <Tooltip
              cursor={{ stroke: 'var(--color-muted)', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const p = payload[0].payload as TrendPoint
                return (
                  <div className="rounded-xl border border-line bg-raised px-3 py-2 text-sm shadow-lg">
                    <p className="text-muted">{p.tooltip}</p>
                    {p.soFar !== null && <p className="font-semibold">Spent so far {formatMoney(p.soFar)}</p>}
                    {p.soFar === null && p.forecast != null && <p className="font-semibold">Forecast ≈ {formatMoney(p.forecast)}</p>}
                    <p className="text-muted">
                      {previousName}: {formatMoney(p.previousSoFar)}
                    </p>
                  </div>
                )
              }}
            />
            <Line
              dataKey="previousSoFar"
              stroke="var(--color-muted)"
              strokeOpacity={0.7}
              strokeWidth={1.6}
              strokeDasharray="4 4"
              dot={false}
              activeDot={false}
              isAnimationActive={false}
            />
            {projected !== null && (
              <Line
                dataKey="forecast"
                stroke="var(--color-accent)"
                strokeOpacity={0.75}
                strokeWidth={2}
                strokeDasharray="1 5"
                strokeLinecap="round"
                dot={false}
                activeDot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            )}
            <Area
              dataKey="soFar"
              stroke="var(--color-accent)"
              strokeWidth={2.6}
              fill="url(#soFarFill)"
              dot={false}
              activeDot={{ r: 5, fill: 'var(--color-accent)', stroke: 'var(--color-canvas)', strokeWidth: 3 }}
              connectNulls={false}
              // Drawn immediately: the library's draw-in animation can stall when the
              // app opens in the background, leaving the line invisible
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Legend with both totals */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-[3px] w-3.5 rounded-full bg-accent" aria-hidden="true" />
          This {kind} {formatMoney(now)}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3.5 border-t-2 border-dashed border-muted" aria-hidden="true" />
          {previousName} {formatMoney(before)}
        </span>
        {projected !== null && (
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 border-t-2 border-dotted border-accent" aria-hidden="true" />
            Forecast ≈ {formatMoney(projected)}
          </span>
        )}
        <span className="ml-auto">Tap a {kind === 'year' ? 'month' : 'day'} to see it</span>
      </div>
    </div>
  )
}

export default TrendChart
