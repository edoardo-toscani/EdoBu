// All transactions for one month, grouped by day, with search and a category filter.
import { useState } from 'react'
import TransactionList from '../components/TransactionList'
import { TYPE_LABELS } from '../lib/categories'
import { useMonthTransactions } from '../lib/data'
import { categoryIdsOf } from '../lib/splits'
import { currentMonth, monthLabel, shiftMonth } from '../lib/format'
import type { Category, CategoryType, Transaction } from '../lib/types'

type Props = { categories: Category[]; version: number; onEdit: (t: Transaction) => void }

const ALL = 'all'
const NONE = 'none' // Uncategorized

const fieldClass =
  'w-full rounded-md border border-grid bg-paper px-3 py-2.5 text-base text-graphite outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-ink/30'

function Transactions({ categories, version, onEdit }: Props) {
  const [month, setMonth] = useState(currentMonth)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState(ALL)
  const { rows, error } = useMonthTransactions(month, version)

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
  const types = Object.keys(TYPE_LABELS) as CategoryType[]

  const arrowClass =
    'flex size-10 items-center justify-center rounded-md text-xl text-ink outline-none hover:bg-grid/60 focus-visible:ring-2 focus-visible:ring-ink/40'

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Transactions</h1>

      {/* Month picker */}
      <div className="flex items-center justify-between">
        <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month" className={arrowClass}>
          ‹
        </button>
        <p className="text-lg font-semibold" aria-live="polite">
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

      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-margin-red">
          <span aria-hidden="true">⚠</span>
          Couldn't load transactions: {error}. Check your connection and reload the page.
        </p>
      )}

      {rows && visible.length === 0 && (
        <p className="squared rounded-lg border border-grid px-5 py-8 text-pencil">
          {filtering
            ? 'Nothing matches. Try another search or category.'
            : `No transactions in ${monthLabel(month)}. Tap + Add to add one.`}
        </p>
      )}

      {visible.length > 0 && <TransactionList rows={visible} categories={categories} onEdit={onEdit} />}
    </div>
  )
}

export default Transactions
