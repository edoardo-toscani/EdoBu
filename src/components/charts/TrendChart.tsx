// Spending over the period: one bar per day (week, month) or per month (year).
// Tap or hover a bar for its total.
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TrendPoint } from '../../lib/dashboard'
import { formatMoney } from '../../lib/format'
import type { PeriodKind } from '../../lib/period'

const axisText = { fill: 'var(--color-pencil)', fontSize: 12 }

/** Which labels to show under the bars, so they never crowd */
function tickIndexes(kind: PeriodKind, count: number): number[] {
  if (kind === 'month') return [0, 7, 14, 21, 28].filter((i) => i < count) // 1, 8, 15, 22, 29
  return Array.from({ length: count }, (_, i) => i) // every day of a week, every month of a year
}

function TrendChart({ points, kind }: { points: TrendPoint[]; kind: PeriodKind }) {
  return (
    <ResponsiveContainer width="100%" height={170}>
      <BarChart data={points} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-grid)" />
        <XAxis
          dataKey="index"
          ticks={tickIndexes(kind, points.length)}
          tickFormatter={(i: number) => points[i]?.label ?? ''}
          interval={0}
          tickLine={false}
          axisLine={false}
          tick={axisText}
        />
        <YAxis
          width={52}
          tickLine={false}
          axisLine={false}
          tick={axisText}
          allowDecimals={false}
          tickFormatter={(v: number) => `€ ${v}`}
        />
        <Tooltip
          cursor={{ fill: 'var(--color-grid)', opacity: 0.6 }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null
            const point = payload[0].payload as TrendPoint
            return (
              <div className="rounded-md border border-grid bg-paper px-3 py-2 text-sm shadow-md">
                <p className="text-pencil">{point.tooltip}</p>
                <p className="font-semibold">{formatMoney(point.amount)}</p>
              </div>
            )
          }}
        />
        <Bar
          dataKey="amount"
          fill="var(--color-ink)"
          radius={[2, 2, 0, 0]}
          maxBarSize={kind === 'month' ? 10 : 22}
          isAnimationActive={false}
        />
      </BarChart>
    </ResponsiveContainer>
  )
}

export default TrendChart
