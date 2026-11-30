// Add or edit one transaction. Built for speed on the phone:
// amount is focused straight away, today's date is pre-filled, one tap picks a category.
import { useState, type FormEvent } from 'react'
import { categoriesFor, categoryColour } from '../lib/categories'
import { amountForInput, parseAmount, todayISO } from '../lib/format'
import { supabase } from '../lib/supabase'
import type { Category, Direction, Transaction } from '../lib/types'

type Props = {
  categories: Category[]
  transaction: Transaction | null // null = adding a new one
  onDone: (message: string) => void
}

const fieldClass =
  'w-full rounded-md border border-grid bg-paper px-3 py-3 text-base text-graphite outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-ink/30'

function TransactionForm({ categories, transaction, onDone }: Props) {
  const [direction, setDirection] = useState<Direction>(transaction?.direction ?? 'out')
  const [amountText, setAmountText] = useState(transaction ? amountForInput(transaction.amount) : '')
  const [categoryId, setCategoryId] = useState<string | null>(transaction?.category_id ?? null)
  const [date, setDate] = useState(transaction?.date ?? todayISO())
  const [note, setNote] = useState(transaction?.note ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const options = categoriesFor(direction, categories)

  function changeDirection(next: Direction) {
    setDirection(next)
    // Drop the chosen category if it doesn't fit (e.g. "Groceries" for money in)
    if (categoryId && !categoriesFor(next, categories).some((c) => c.id === categoryId)) {
      setCategoryId(null)
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const amount = parseAmount(amountText)
    if (amount === null) return setError('Enter an amount above zero, like 12,50.')
    if (!date) return setError('Pick a date.')

    setBusy(true)
    setError('')
    const fields = { date, amount, direction, category_id: categoryId, note: note.trim() || null }
    const { error } = transaction
      ? await supabase.from('transactions').update(fields).eq('id', transaction.id)
      : await supabase.from('transactions').insert({ ...fields, source: 'manual' })
    setBusy(false)
    if (error) return setError(`Couldn't save: ${error.message}. Check your connection and try again.`)
    onDone('Saved')
  }

  async function handleDelete() {
    if (!transaction) return
    setBusy(true)
    const { error } = await supabase.from('transactions').delete().eq('id', transaction.id)
    setBusy(false)
    if (error) return setError(`Couldn't delete: ${error.message}. Check your connection and try again.`)
    onDone('Deleted')
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-5">
      {/* Money out / Money in */}
      <div role="radiogroup" aria-label="Direction" className="grid grid-cols-2 gap-1 rounded-md border border-grid p-1">
        {(['out', 'in'] as const).map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={direction === d}
            onClick={() => changeDirection(d)}
            className="rounded py-2 font-semibold text-pencil outline-none focus-visible:ring-2 focus-visible:ring-ink/40 aria-checked:bg-ink aria-checked:text-paper"
          >
            {d === 'out' ? 'Money out' : 'Money in'}
          </button>
        ))}
      </div>

      {/* Amount */}
      <label className="flex flex-col gap-1">
        <span className="text-sm text-pencil">Amount</span>
        <span className="flex items-center gap-2 rounded-md border border-grid px-3 focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/30">
          <span className="text-2xl font-semibold text-pencil" aria-hidden="true">
            €
          </span>
          <input
            inputMode="decimal"
            autoFocus={!transaction}
            placeholder="0,00"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className="money w-full bg-transparent py-3 text-2xl font-semibold text-graphite outline-none placeholder:text-grid"
          />
        </span>
      </label>

      {/* Category: one tap */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm text-pencil">Category</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={categoryId === c.id}
              onClick={() => setCategoryId(categoryId === c.id ? null : c.id)}
              className="flex items-center gap-2 rounded-full border border-grid px-3 py-1.5 text-sm text-graphite outline-none focus-visible:ring-2 focus-visible:ring-ink/40 aria-pressed:border-ink aria-pressed:bg-ink/10 aria-pressed:font-semibold aria-pressed:text-ink"
            >
              <span className="size-2.5 rounded-full" style={{ backgroundColor: categoryColour(c) }} aria-hidden="true" />
              {c.name}
            </button>
          ))}
        </div>
        {!categoryId && <p className="text-[13px] text-pencil">No category picked: it will be saved as Uncategorized.</p>}
      </fieldset>

      {/* Date and note */}
      <div className="grid grid-cols-[auto_1fr] gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-pencil">Date</span>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-pencil">Note (optional)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Pizza with Marco" className={fieldClass} />
        </label>
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-margin-red">
          <span aria-hidden="true">⚠</span>
          {error}
        </p>
      )}

      {/* Stays pinned to the bottom of the panel, so it's reachable without scrolling */}
      <div className="sticky -bottom-6 -mx-4 bg-paper px-4 pt-2 pb-6">
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-md bg-ink px-4 py-3 text-base font-semibold text-paper outline-none focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:opacity-60"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>

      {/* Delete, with a second step so it can't happen by accident */}
      {transaction &&
        (confirmingDelete ? (
          <div className="flex flex-col gap-3 border-t border-grid pt-4">
            <p>Delete this transaction? This can't be undone.</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="rounded-md border border-grid py-3 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
              >
                Keep it
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy}
                className="rounded-md bg-graphite py-3 font-semibold text-paper outline-none focus-visible:ring-2 focus-visible:ring-ink/40 disabled:opacity-60"
              >
                Delete
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="self-center rounded-md px-3 py-2 text-pencil underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
          >
            Delete transaction
          </button>
        ))}
    </form>
  )
}

export default TransactionForm
