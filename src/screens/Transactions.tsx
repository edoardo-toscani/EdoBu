// Transactions for one month, or all time, grouped by day, with search and a category
// filter. A summary line adds up whatever is showing.
import { useState } from 'react'
import ErrorText from '../components/ErrorText'
import ScreenHeader from '../components/ScreenHeader'
import { SkeletonRows } from '../components/Skeleton'
import TransactionList from '../components/TransactionList'
import { fieldClass, focusRing } from '../components/ui'
import { TYPE_LABELS } from '../lib/categories'
import { useRangeTransactions } from '../lib/data'
import { categoryIdsOf, netAmount } from '../lib/splits'
import { currentMonth, formatMoney, monthLabel, monthRange, shiftMonth } from '../lib/format'
import type { Category, CategoryType, Transaction } from '../lib/types'

type Props = { categories: Category[]; version: number; onOpen: (t: Transaction) => void }

const ALL = 'all'
const NONE = 'none' // Uncategorized

type Scope = 'month' | 'all'
const ALL_TIME = { start: '2000-01-01', end: '2100-01-01' }

function Transactions({ categories, version, onOpen }: Props) {
  const [month, setMonth] = useState(currentMonth)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState(ALL)
  const [scope, setScope] = useState<Scope>('month')
  const range = scope === 'all' ? ALL_TIME : monthRange(month)
  const { rows, error } = useRangeTransactions(range.start, range.end, version)

  const categoryById = new Map(categories.map((c) => [c.id, c]))
  const query = search.trim().toLowerCase()

  const visible = (rows ?? []).filter((t) => {
    const ids = categoryIdsOf(t) // a split transaction counts under each of its parts
    if (categoryFilter === NONE && !ids.includes(null)) return false
    if (categoryFilter !== ALL && categoryFilter !== NONE && !ids.includes(categoryFilter)) return false
    if (!query) return true
    const names = ids.map((id) => (id ? categoryById.get(id)?.name : 'Uncategorized'))
    const partNotes = t.splits.map((s) => s.note)
    return [t.note, t.description, t.merchant, ...names, ...partNotes].some((text) => text?.toLowerCase().includes(query))
  })

  const filtering = query !== '' || categoryFilter !== ALL
  const sum = (direction: 'in' | 'out') =>
    visible.filter((t) => t.direction === direction).reduce((acc, t) => acc + Math.round(netAmount(t) * 100), 0) / 100 // paybacks net out
  const where = scope === 'all' ? 'all time' : monthLabel(month)
  const types = Object.keys(TYPE_LABELS) as CategoryType[]

  const arrowClass = `press grid size-10 place-items-center rounded-xl text-xl text-accent hover:bg-raised ${focusRing}`

  return (
    <div className="flex flex-col gap-[14px]">
      <ScreenHeader title="Activity" />

      {/* This month · All time */}
      <div role="radiogroup" aria-label="Show" className="grid grid-cols-2 rounded-[14px] bg-raised p-[3px]">
        {(['month', 'all'] as const).map((s) => (
          <button
            key={s}
            role="radio"
            aria-checked={scope === s}
            onClick={() => setScope(s)}
            className={`rounded-[11px] py-2 text-[13px] font-semibold text-muted aria-checked:bg-[#1e3a8a] aria-checked:text-white ${focusRing}`}
          >
            {s === 'month' ? 'One month' : 'All time'}
          </button>
        ))}
      </div>

      {/* Month picker (one-month view only) */}
      <div className={`flex items-center justify-between ${scope === 'all' ? 'hidden' : ''}`}>
        <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month" className={arrowClass}>
          ‹
        </button>
        <p className="text-base font-semibold" aria-live="polite">
          {monthLabel(month)}
        </p>
        <button onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month" className={arrowClass}>
          ›
        </button>
      </div>

      {/* Search and filter */}
      <div className="grid grid-cols-2 gap-3">
        <label>
          <span className="sr-only">Search</span>
          <input type="search" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} className={fieldClass} />
        </label>
        <label>
          <span className="sr-only">Category</span>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={fieldClass}>
            <option value={ALL}>All categories</option>
            <option value={NONE}>Uncategorized</option>
            {types.map((type) => (
              <optgroup key={type} label={TYPE_LABELS[type]}>
                {categories
                  .filter((c) => c.type === type)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>

      {error && <ErrorText>Couldn't load transactions: {error}. Check your connection and reload the page.</ErrorText>}

      {!rows && !error && (
        <div className="card p-[18px]">
          <SkeletonRows count={6} />
        </div>
      )}

      {rows && visible.length > 0 && (filtering || scope === 'all') && (
        <p className="px-1 text-[13px] text-muted" aria-live="polite">
          {visible.length} {visible.length === 1 ? 'transaction' : 'transactions'} in {where}
          {sum('out') > 0 && <> · <span className="text-fg">{formatMoney(sum('out'))}</span> out</>}
          {sum('in') > 0 && <> · <span className="text-positive">{formatMoney(sum('in'))}</span> in</>}
        </p>
      )}

      {rows && visible.length === 0 && (
        <div className="card flex flex-col items-start gap-3 px-5 py-6 text-muted">
          <p>
            {filtering ? `Nothing matches in ${where}.` : `No transactions in ${monthLabel(month)}. Tap + to add one.`}
          </p>
          {filtering && scope === 'month' && (
            <button onClick={() => setScope('all')} className={`rounded text-sm font-semibold text-accent ${focusRing}`}>
              Search all time instead
            </button>
          )}
        </div>
      )}

      {visible.length > 0 && (
        <div className="card px-[18px] py-3">
          <TransactionList rows={visible} categories={categories} onOpen={onOpen} />
        </div>
      )}
    </div>
  )
}

export default Transactions
