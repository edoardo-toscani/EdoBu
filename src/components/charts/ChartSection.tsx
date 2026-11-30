// A dashboard section with a chart and, as DESIGN.md asks, a "Show as table" option.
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
    <section className="flex flex-col gap-3 border-t border-grid pt-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button
          onClick={() => setAsTable(!asTable)}
          className={`shrink-0 rounded text-sm text-ink underline-offset-4 hover:underline ${focusRing}`}
        >
          {asTable ? 'Show as chart' : 'Show as table'}
        </button>
      </div>
      {subtitle && <div className="-mt-2 text-[13px] text-pencil">{subtitle}</div>}

      {asTable ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-grid text-left text-pencil">
              <th className="py-1.5 font-normal">{tableHeading}</th>
              <th className="py-1.5 text-right font-normal">Amount</th>
            </tr>
          </thead>
          <tbody>
            {table.map((row) => (
              <tr key={row.label} className="border-b border-grid">
                <td className="py-1.5">{row.label}</td>
                <td className="money py-1.5 text-right">
                  {formatMoney(row.amount)}
                  {row.extra && <span className="ml-2 text-pencil">{row.extra}</span>}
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
