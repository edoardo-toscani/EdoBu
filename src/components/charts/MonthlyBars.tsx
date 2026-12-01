// Spending per month as stacked bars (one colour per group or category), with
// money in as a dotted line on top when looking at everything. The month I'm in
// is paler (not finished yet). Tap a month to see its payments.
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMoney } from '../../lib/format'
import type { Series, TrendMonth } from '../../lib/trends'

type Props = {
  months: TrendMonth[]
  series: Series[]
  moneyIn?: number[] // shown as a dotted line when given
  onSelect?: (index: number) => void
}

const axisText = { fill: 'var(--color-muted)', fontSize: 11 }
const MARGIN = 4

function MonthlyBars({ months, series, moneyIn, onSelect }: Props) {
  const data = months.map((m, i) => {
    const row: Record<string, number | string | boolean | null> = { label: m.label, long: m.long, finished: m.finished }
    for (const s of series) row[s.key] = s.values[i]
    if (moneyIn) row.moneyIn = m.finished ? moneyIn[i] : null // the running month isn't complete yet
    return row
  })

  return (
    <div
      onClick={(e) => {
        // Which month was tapped: worked out from where the tap landed (bars are evenly spaced)
        const box = e.currentTarget.getBoundingClientRect()
        const share = (e.clientX - box.left - MARGIN) / (box.width - 2 * MARGIN)
        onSelect?.(Math.min(months.length - 1, Math.max(0, Math.floor(share * months.length))))
      }}
    >
      <ResponsiveContainer width="100%" height={190}>
        <ComposedChart data={data} margin={{ top: 10, right: MARGIN, bottom: 0, left: MARGIN }} className="cursor-pointer">
          <CartesianGrid vertical={false} stroke="var(--color-line)" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisText} interval={0} />
          <YAxis hide />
          <Tooltip
            cursor={{ fill: 'rgb(255 255 255 / 0.04)' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const row = payload[0].payload as Record<string, number | string | boolean | null>
              const spent = series.reduce((sum, s) => sum + Number(row[s.key] ?? 0), 0)
              return (
                <div className="rounded-xl border border-line bg-raised px-3 py-2 text-sm shadow-lg">
                  <p className="text-muted">
                    {String(row.long)}
                    {row.finished ? '' : ' (so far)'}
                  </p>
                  <p className="font-semibold">Spent {formatMoney(spent)}</p>
                  {moneyIn && row.moneyIn !== null && <p className="text-muted">Money in {formatMoney(Number(row.moneyIn))}</p>}
                </div>
              )
            }}
          />
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId="spent"
              fill={s.colour}
              fillOpacity={s.opacity ?? 1}
              stroke="var(--color-surface)"
              strokeWidth={1}
              radius={i === series.length - 1 ? [5, 5, 0, 0] : 0}
              maxBarSize={30}
              isAnimationActive={false}
              // the running month is paler
              shape={(props: unknown) => {
                const p = props as { x: number; y: number; width: number; height: number; payload: { finished: boolean } }
                if (!p.height || p.height <= 0) return <g />
                const r = i === series.length - 1 ? Math.min(5, p.height) : 0
                const { x, y, width: w, height: h } = p
                const path = r
                  ? `M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + h} Z`
                  : `M${x},${y} h${w} v${h} h${-w} Z`
                return <path d={path} fill={s.colour} fillOpacity={(s.opacity ?? 1) * (p.payload.finished ? 1 : 0.45)} stroke="var(--color-surface)" strokeWidth={1} />
              }}
            />
          ))}
          {moneyIn && (
            <Line
              dataKey="moneyIn"
              stroke="var(--color-positive)"
              strokeWidth={2}
              strokeDasharray="1 5"
              strokeLinecap="round"
              dot={{ r: 3, fill: 'var(--color-positive)', strokeWidth: 0 }}
              activeDot={false}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export default MonthlyBars
