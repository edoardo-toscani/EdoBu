// A drill-down: what's behind a group, a category, or a day on the chart.
// Shows the total, how many payments, an optional extra block (e.g. the
// categories in a group), and the payments themselves. Tap one to open it.
import type { ReactNode } from 'react'
import { formatMoney } from '../lib/format'
import type { Category, Transaction } from '../lib/types'
import Sheet from './Sheet'
import TransactionList from './TransactionList'

type Props = {
  title: string
  subtitle?: string // e.g. "November 2026"
  entries: Transaction[] // spending entries (split parts on their own)
  categories: Category[]
  extra?: ReactNode // shown above the payments
  onOpen: (entry: Transaction) => void
  onClose: () => void
}

function DrillSheet({ title, subtitle, entries, categories, extra, onOpen, onClose }: Props) {
  const total = entries.reduce((sum, e) => sum + Math.round(e.amount * 100), 0) / 100
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date))

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="hero-card px-5 py-4">
          <p className="text-[13px] text-white/75">{subtitle ?? 'Total'}</p>
          <p className="mt-1 text-3xl font-bold tracking-tight">{formatMoney(total)}</p>
          <p className="mt-1 text-[13px] text-white/75">
            {entries.length} {entries.length === 1 ? 'payment' : 'payments'}
            {entries.length > 1 && ` · average ${formatMoney(total / entries.length)}`}
          </p>
        </div>
        {extra}
        {sorted.length > 0 ? (
          <TransactionList rows={sorted} categories={categories} onOpen={onOpen} />
        ) : (
          <p className="text-muted">Nothing here.</p>
        )}
      </div>
    </Sheet>
  )
}

export default DrillSheet
