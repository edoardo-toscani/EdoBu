// A dashboard card with a title, a chart and, as DESIGN.md asks, a "Show as table" option.
import { useState, type ReactNode } from 'react'
import { formatMoney } from '../../lib/format'
import { focusRing } from '../ui'

type Props = {
  title: string
  subtitle?: ReactNode
  chart: ReactNode
  table: { label: string; amount: number; extra?: string }[]
  tableHeading: string // e.g. "Category"
}

function ChartSection({ title, subtitle, chart, table, tableHeading }: Props) {
  const [asTable, setAsTable] = useState(false)

  return (
    <section className="card flex flex-col gap-3 p-[18px]">
      <div>
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-base font-semibold">{title}</h2>
          <button
            onClick={() => setAsTable(!asTable)}
            className={`shrink-0 rounded text-[13px] font-medium text-accent ${focusRing}`}
          >
            {asTable ? 'Chart' : 'Table'}
          </button>
        </div>
        {subtitle && <div className="mt-0.5 text-xs text-muted">{subtitle}</div>}
      </div>

      {asTable ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-muted">
              <th className="py-1.5 font-normal">{tableHeading}</th>
              <th className="py-1.5 text-right font-normal">Amount</th>
            </tr>
          </thead>
          <tbody>
            {table.map((row) => (
              <tr key={row.label} className="border-b border-line last:border-0">
                <td className="py-2">{row.label}</td>
                <td className="money py-2 text-right">
                  {formatMoney(row.amount)}
                  {row.extra && <span className="ml-2 text-muted">{row.extra}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        chart
      )}
    </section>
  )
}

export default ChartSection
