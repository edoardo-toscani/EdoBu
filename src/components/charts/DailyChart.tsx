// Spending through the month: one small bar per day. Tap or hover a bar for that day's total.
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { dayLabel, formatMoney, toISODate } from '../../lib/format'
import type { Month } from '../../lib/types'

type Day = { day: number; amount: number }

const axisText = { fill: 'var(--color-pencil)', fontSize: 12 }

function DailyChart({ daily, month }: { daily: Day[]; month: Month }) {
  const ticks = [1, 8, 15, 22, 29].filter((d) => d <= daily.length)

  return (
    <ResponsiveContainer width="100%" height={170}>
      <BarChart data={daily} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-grid)" />
        <XAxis dataKey="day" ticks={ticks} tickLine={false} axisLine={false} tick={axisText} />
        <YAxis
          width={48}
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
            const { day, amount } = payload[0].payload as Day
            return (
              <div className="rounded-md border border-grid bg-paper px-3 py-2 text-sm shadow-md">
                <p className="text-pencil">{dayLabel(toISODate(new Date(month.year, month.month, day)))}</p>
                <p className="money font-semibold">{formatMoney(amount)}</p>
              </div>
            )
          }}
        />
        <Bar dataKey="amount" fill="var(--color-ink)" radius={[2, 2, 0, 0]} maxBarSize={10} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}

export default DailyChart
