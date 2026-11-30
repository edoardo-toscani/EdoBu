// "Where it went": one horizontal bar per category, largest first, value at the end.
// Each bar uses its category's own colour; labels use text colours (DESIGN.md).
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import type { Slice } from '../../lib/dashboard'
import { formatMoney } from '../../lib/format'

const ROW_HEIGHT = 34
const NAME_WIDTH = 124

/** Category names longer than the label column get "…" */
function shorten(name: string) {
  return name.length > 17 ? `${name.slice(0, 16)}…` : name
}

function CategoryBars({ slices }: { slices: Slice[] }) {
  return (
    <ResponsiveContainer width="100%" height={slices.length * ROW_HEIGHT}>
      <BarChart data={slices} layout="vertical" margin={{ top: 0, right: 84, bottom: 0, left: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis
          type="category"
          dataKey="name"
          width={NAME_WIDTH}
          tickLine={false}
          axisLine={false}
          tick={({ x, y, payload }) => (
            <text x={x} y={y} dy={4} textAnchor="end" fontSize={13} fill="var(--color-graphite)">
              {shorten(String(payload.value))}
            </text>
          )}
        />
        <Bar dataKey="amount" radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}>
          {slices.map((s) => (
            <Cell key={s.key} fill={s.colour} />
          ))}
          <LabelList
            dataKey="amount"
            position="right"
            formatter={(value) => formatMoney(Number(value))}
            style={{ fill: 'var(--color-graphite)', fontSize: 13 }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export default CategoryBars
