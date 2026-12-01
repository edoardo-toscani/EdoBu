// All transactions for one month, grouped by day, with search and a category filter.
import { useState } from 'react'
import ErrorText from '../components/ErrorText'
import { SkeletonRows } from '../components/Skeleton'
import TransactionList from '../components/TransactionList'
import { fieldClass, focusRing } from '../components/ui'
import { TYPE_LABELS } from '../lib/categories'
import { useMonthTransactions } from '../lib/data'
import { categoryIdsOf } from '../lib/splits'
import { currentMonth, monthLabel, shiftMonth } from '../lib/format'
import type { Category, CategoryType, Transaction } from '../lib/types'

type Props = { categories: Category[]; version: number; onEdit: (t: Transaction) => void }

const ALL = 'all'
const NONE = 'none' // Uncategorized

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

  const arrowClass = `press grid size-10 place-items-center rounded-xl text-xl text-accent hover:bg-raised ${focusRing}`

  return (
    <div className="flex flex-col gap-[14px]">
      <h1 className="text-xl font-semibold">Transactions</h1>

      {/* Month picker */}
      <div className="flex items-center justify-between">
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

      {rows && visible.length === 0 && (
        <p className="card px-5 py-8 text-muted">
          {filtering
            ? 'Nothing matches. Try another search or category.'
            : `No transactions in ${monthLabel(month)}. Tap + to add one.`}
        </p>
      )}

      {visible.length > 0 && (
        <div className="card px-[18px] py-3">
          <TransactionList rows={visible} categories={categories} onEdit={onEdit} />
        </div>
      )}
    </div>
  )
}

export default Transactions
