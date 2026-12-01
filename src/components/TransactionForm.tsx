// Add or edit one transaction. Built for speed on the phone:
// amount is focused straight away, today's date is pre-filled, one tap picks a category.
// A transaction can also be split into parts with different categories (e.g. one Amazon order).
import { useState, type FormEvent } from 'react'
import { categoriesFor, categoryColour } from '../lib/categories'
import { amountForInput, parseAmount, todayISO } from '../lib/format'
import { remainingCents, saveSplits, type PartDraft } from '../lib/splits'
import { supabase } from '../lib/supabase'
import type { Category, Direction, Transaction } from '../lib/types'
import ConfirmDelete from './ConfirmDelete'
import type { RuleOfferInfo } from './RuleOffer'
import SplitEditor from './SplitEditor'

type Props = {
  categories: Category[]
  transaction: Transaction | null // null = adding a new one
  // offer: set when I re-categorized an imported transaction, to suggest a rule
  onDone: (message: string, offer?: RuleOfferInfo) => void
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
  const wasSplit = (transaction?.splits.length ?? 0) > 0
  const [splitting, setSplitting] = useState(wasSplit)
  const [parts, setParts] = useState<PartDraft[]>(() =>
    wasSplit
      ? transaction!.splits.map((s, i) => ({
          key: i,
          amountText: amountForInput(s.amount),
          categoryId: s.category_id,
          note: s.note ?? '',
        }))
      : [],
  )

  const options = categoriesFor(direction, categories)

  /** Start splitting: part 1 = the whole amount in the current category, part 2 empty. */
  function startSplit() {
    setParts([
      { key: 1, amountText: amountText, categoryId, note: '' },
      { key: 2, amountText: '', categoryId: null, note: '' },
    ])
    setSplitting(true)
  }

  /** Back to one category: keep the category of the largest part. */
  function removeSplit() {
    const largest = [...parts].sort((a, b) => (parseAmount(b.amountText) ?? 0) - (parseAmount(a.amountText) ?? 0))[0]
    setCategoryId(largest?.categoryId ?? null)
    setSplitting(false)
  }

  function changeDirection(next: Direction) {
    setDirection(next)
    // Drop the chosen category if it doesn't fit (e.g. "Groceries" for money in)
    const fits = (id: string | null) => !id || categoriesFor(next, categories).some((c) => c.id === id)
    if (!fits(categoryId)) setCategoryId(null)
    setParts((list) => list.map((p) => (fits(p.categoryId) ? p : { ...p, categoryId: null })))
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const amount = parseAmount(amountText)
    if (amount === null) return setError('Enter an amount above zero, like 12,50.')
    if (!date) return setError('Pick a date.')
    if (splitting) {
      if (parts.length < 2) return setError('A split needs at least two parts. Add a part, or tap Remove split.')
      const left = remainingCents(parts, amount)
      if (left === null) return setError('Every part needs an amount above zero, like 12,50.')
      if (left > 0) return setError(`The parts are ${(left / 100).toFixed(2).replace('.', ',')} € short of the total.`)
      if (left < 0) return setError(`The parts are ${(-left / 100).toFixed(2).replace('.', ',')} € over the total.`)
    }

    setBusy(true)
    setError('')
    const fields = { date, amount, direction, category_id: splitting ? null : categoryId, note: note.trim() || null }
    const { data, error } = transaction
      ? await supabase.from('transactions').update(fields).eq('id', transaction.id).select('id').single()
      : await supabase.from('transactions').insert({ ...fields, source: 'manual' }).select('id').single()
    if (error) {
      setBusy(false)
      return setError(`Couldn't save: ${error.message}. Check your connection and try again.`)
    }
    // Save the parts (or remove an old split) in one go
    if (splitting || wasSplit) {
      const problem = await saveSplits(
        data.id,
        splitting
          ? parts.map((p) => ({ amount: parseAmount(p.amountText)!, category_id: p.categoryId, note: p.note.trim() || null }))
          : [],
      )
      if (problem) {
        setBusy(false)
        return setError(problem)
      }
    }
    setBusy(false)
    if (splitting) return onDone('Saved')
    const recategorized =
      transaction?.source !== 'manual' && transaction?.merchant && categoryId && categoryId !== transaction.category_id
    onDone('Saved', recategorized ? { matchText: transaction.merchant!, categoryId } : undefined)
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

      {splitting ? (
        <>
          <SplitEditor parts={parts} onChange={setParts} options={options} total={parseAmount(amountText)} />
          <button
            type="button"
            onClick={removeSplit}
            className="self-start rounded px-1 text-sm text-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ink/40"
          >
            Remove split
          </button>
        </>
      ) : (
        <>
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
          <button
            type="button"
            onClick={startSplit}
            className="self-start rounded px-1 text-sm text-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ink/40"
          >
            Split into categories
          </button>
        </>
      )}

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

      {transaction && (
        <ConfirmDelete
          label="Delete transaction"
          question="Delete this transaction? This can't be undone."
          busy={busy}
          onConfirm={handleDelete}
        />
      )}
    </form>
  )
}

export default TransactionForm
