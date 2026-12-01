// Add or edit one transaction. Built for speed on the phone: amount is focused
// straight away, today's date is pre-filled, my most-used categories come first,
// and typing a note can pick the category for me (from my rules and history).
// A transaction can also be split into parts with different categories (e.g. one Amazon order).
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { categoriesFor } from '../lib/categories'
import { amountForInput, parseAmount, todayISO } from '../lib/format'
import { loadRules } from '../lib/rules'
import { remainingCents, saveSplits, type PartDraft } from '../lib/splits'
import { loadQuickAddHints, suggestCategory, type QuickAddHints } from '../lib/suggest'
import { supabase } from '../lib/supabase'
import type { Category, Direction, Rule, Transaction } from '../lib/types'
import CategoryBadge from './CategoryBadge'
import ConfirmDelete from './ConfirmDelete'
import ErrorText from './ErrorText'
import { fieldClass, focusRing, haptic, primaryButton } from './ui'
import type { RuleOfferInfo } from './RuleOffer'
import SplitEditor from './SplitEditor'

type Props = {
  categories: Category[]
  transaction: Transaction | null // null = adding a new one
  // offer: set when I re-categorized an imported transaction, to suggest a rule;
  // spentIn: categories this spending went into, so the app can warn about budgets
  onDone: (message: string, offer?: RuleOfferInfo, spentIn?: string[]) => void
}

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

  // ---- Quick add: most-used categories first, and a suggestion from the note ----
  const [hints, setHints] = useState<QuickAddHints | null>(null)
  const [rules, setRules] = useState<Rule[]>([])
  const [suggested, setSuggested] = useState(false) // the category was picked from the note
  const pickedByHand = useRef(transaction !== null) // when editing, never override my choice

  useEffect(() => {
    // Nice to have: if these can't load, the form still works exactly as before
    loadQuickAddHints().then(setHints).catch(() => {})
    loadRules().then(setRules).catch(() => {})
  }, [])

  const usage = hints?.usage ?? new Map<string, number>()
  const options = [...categoriesFor(direction, categories)].sort(
    (a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0), // stable: equal counts keep A–Z order
  )

  function changeNote(text: string) {
    setNote(text)
    if (pickedByHand.current || !hints) return
    const id = suggestCategory(text, direction, hints, rules)
    const fits = id && options.some((c) => c.id === id)
    setCategoryId(fits ? id : null)
    setSuggested(!!fits)
  }

  function pickCategory(id: string) {
    pickedByHand.current = true
    setSuggested(false)
    setCategoryId(categoryId === id ? null : id)
  }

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
    // Saving it myself counts as reviewed, so it leaves "To review"
    const fields = { date, amount, direction, category_id: splitting ? null : categoryId, note: note.trim() || null, needs_review: false }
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
    haptic()
    // Categories this money went out to (for the budget warning)
    const spentIn =
      direction === 'out'
        ? (splitting ? parts.map((p) => p.categoryId) : [categoryId]).filter((id): id is string => !!id)
        : []
    if (splitting) return onDone('Saved', undefined, spentIn)
    const recategorized =
      transaction?.source !== 'manual' && transaction?.merchant && categoryId && categoryId !== transaction.category_id
    onDone('Saved', recategorized ? { matchText: transaction.merchant!, categoryId } : undefined, spentIn)
  }

  async function handleDelete() {
    if (!transaction) return
    setBusy(true)
    const { error } = await supabase.from('transactions').delete().eq('id', transaction.id)
    setBusy(false)
    if (error) return setError(`Couldn't delete: ${error.message}. Check your connection and try again.`)
    haptic()
    onDone('Deleted')
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-5">
      {/* Money out / Money in */}
      <div role="radiogroup" aria-label="Direction" className="grid grid-cols-2 rounded-[14px] bg-raised p-[3px]">
        {(['out', 'in'] as const).map((d) => (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={direction === d}
            onClick={() => changeDirection(d)}
            className={`rounded-[11px] py-2 text-sm font-semibold text-muted transition-colors aria-checked:bg-[#1e3a8a] aria-checked:text-white aria-checked:shadow-[0_4px_12px_rgb(30_58_138_/_0.5)] ${focusRing}`}
          >
            {d === 'out' ? 'Money out' : 'Money in'}
          </button>
        ))}
      </div>

      {/* Amount */}
      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Amount</span>
        <span className="flex items-center gap-2 rounded-[18px] border border-line bg-raised px-4 focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/40">
          <span className="text-3xl font-semibold text-muted" aria-hidden="true">
            €
          </span>
          <input
            inputMode="decimal"
            autoFocus={!transaction}
            placeholder="0,00"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className="w-full bg-transparent py-3.5 text-3xl font-bold tracking-tight text-fg outline-none placeholder:text-muted/40"
          />
        </span>
      </label>

      {/* Note: typing it can pick the category (rules + my history) */}
      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Note (optional)</span>
        <input
          value={note}
          onChange={(e) => changeNote(e.target.value)}
          placeholder="e.g. Esselunga, pizza with Marco"
          className={fieldClass}
        />
      </label>

      {splitting ? (
        <>
          <SplitEditor parts={parts} onChange={setParts} options={options} total={parseAmount(amountText)} />
          <button
            type="button"
            onClick={removeSplit}
            className={`press self-start rounded-xl bg-raised px-3 py-2 text-sm font-semibold text-accent ${focusRing}`}
          >
            Remove split
          </button>
        </>
      ) : (
        <>
          {/* Category: one tap */}
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 flex w-full items-center justify-between text-sm text-muted">
              <span>Category</span>
              {suggested && (
                <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">Suggested from your note</span>
              )}
            </legend>
            <div className="flex flex-wrap gap-2">
              {options.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={categoryId === c.id}
                  onClick={() => pickCategory(c.id)}
                  className={`press flex items-center gap-2 rounded-full border border-transparent bg-raised py-1 pr-3 pl-1 text-sm text-fg aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:font-semibold aria-pressed:text-accent ${focusRing}`}
                >
                  <CategoryBadge category={c} size={26} />
                  {c.name}
                </button>
              ))}
            </div>
            {!categoryId && <p className="text-[13px] text-muted">No category picked: it will be saved as Uncategorized.</p>}
          </fieldset>
          <button
            type="button"
            onClick={startSplit}
            className={`press self-start rounded-xl bg-raised px-3 py-2 text-sm font-semibold text-accent ${focusRing}`}
          >
            Split into categories
          </button>
        </>
      )}

      {/* Date */}
      <div>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Date</span>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
        </label>
      </div>

      {error && <ErrorText>{error}</ErrorText>}

      {/* Stays pinned to the bottom of the panel, so it's reachable without scrolling */}
      <div className="sticky -bottom-6 -mx-[18px] bg-gradient-to-t from-[#0e1528] from-70% to-transparent px-[18px] pt-5 pb-6">
        <button type="submit" disabled={busy} className={primaryButton}>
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
