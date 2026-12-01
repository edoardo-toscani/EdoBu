// Create or edit an expected income: who/what, how much a month, roughly which
// day, from which month (and until which, if it ends), and its category, which
// is how EdoBu recognises it when it arrives.
import { useState, type FormEvent } from 'react'
import { deleteExpectedIncome, saveExpectedIncome, type ExpectedIncome } from '../lib/expectedIncome'
import { amountForInput, parseAmount } from '../lib/format'
import type { Category } from '../lib/types'
import CategoryBadge from './CategoryBadge'
import ConfirmDelete from './ConfirmDelete'
import ErrorText from './ErrorText'
import { fieldClass, focusRing, haptic, primaryButton } from './ui'

type Props = {
  entry: ExpectedIncome | null // null = creating a new one
  categories: Category[]
  onDone: (message: string) => void
}

const chipClass = `press flex items-center gap-2 rounded-full border border-transparent bg-raised py-1 pr-3 pl-1 text-sm text-fg aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:font-semibold aria-pressed:text-accent ${focusRing}`

/** "2026-12-01" <-> "2026-12" (what a month field uses) */
const toMonthInput = (iso: string | null) => (iso ? iso.slice(0, 7) : '')
const fromMonthInput = (value: string) => (value ? `${value}-01` : null)

function thisMonthInput(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function ExpectedIncomeForm({ entry, categories, onDone }: Props) {
  const incomeCategories = categories.filter((c) => c.type === 'income')
  const [name, setName] = useState(entry?.name ?? '')
  const [amountText, setAmountText] = useState(entry ? amountForInput(entry.amount) : '')
  const [dayText, setDayText] = useState(entry ? String(entry.day_of_month) : '1')
  const [from, setFrom] = useState(toMonthInput(entry?.start_month ?? null) || thisMonthInput())
  const [until, setUntil] = useState(toMonthInput(entry?.end_month ?? null))
  const [categoryId, setCategoryId] = useState<string | null>(
    entry?.category_id ?? incomeCategories.find((c) => c.name === 'Family support')?.id ?? null,
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const amount = parseAmount(amountText)
    const day = Number(dayText)
    if (!name.trim()) return setError('Give it a name, like Parents or Salary.')
    if (amount === null) return setError('Enter the monthly amount, like 300.')
    if (!Number.isInteger(day) || day < 1 || day > 31) return setError('Enter a day of the month from 1 to 31.')
    if (!from) return setError('Pick the first month it comes in.')
    if (until && until < from) return setError('“Until” can’t be before “From”.')
    if (!categoryId) return setError('Pick the category it arrives in, so EdoBu can recognise it.')
    setBusy(true)
    const problem = await saveExpectedIncome(entry?.id ?? null, {
      name: name.trim(),
      amount,
      day_of_month: day,
      start_month: fromMonthInput(from)!,
      end_month: fromMonthInput(until),
      category_id: categoryId,
    })
    setBusy(false)
    if (problem) return setError(problem)
    haptic()
    onDone('Saved')
  }

  async function handleDelete() {
    if (!entry) return
    setBusy(true)
    const problem = await deleteExpectedIncome(entry.id)
    setBusy(false)
    if (problem) return setError(problem)
    haptic()
    onDone('Deleted')
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Parents" className={fieldClass} />
      </label>

      <div className="grid grid-cols-[1fr_auto] gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Each month</span>
          <span className="flex items-center gap-2 rounded-[14px] border border-line bg-raised px-3.5 focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/40">
            <span className="text-lg font-semibold text-muted" aria-hidden="true">
              €
            </span>
            <input
              inputMode="decimal"
              placeholder="300"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              className={`${fieldClass} border-0! bg-transparent! px-0! text-lg font-bold focus-visible:ring-0!`}
            />
          </span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Around day</span>
          <input
            inputMode="numeric"
            value={dayText}
            onChange={(e) => setDayText(e.target.value)}
            aria-describedby="day-hint"
            className={`${fieldClass} w-20! text-center text-lg font-bold`}
          />
        </label>
      </div>
      <p id="day-hint" className="-mt-3 text-[13px] text-muted">
        The day it usually arrives, e.g. 27 for a salary paid on the 27th. The 31st means the last day in shorter months.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">From</span>
          <input type="month" value={from} onChange={(e) => setFrom(e.target.value)} className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Until (optional)</span>
          <input type="month" value={until} onChange={(e) => setUntil(e.target.value)} className={fieldClass} />
        </label>
      </div>
      <p className="-mt-3 text-[13px] text-muted">
        Leave “Until” empty if it keeps coming. When the amount changes, set “Until” here and add a new one with the new amount.
      </p>

      <fieldset>
        <legend className="mb-2 text-sm text-muted">Arrives as</legend>
        <div className="flex flex-wrap gap-2">
          {incomeCategories.map((c) => (
            <button key={c.id} type="button" aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)} className={chipClass}>
              <CategoryBadge category={c} size={26} />
              {c.name}
            </button>
          ))}
        </div>
        <p className="mt-2 text-[13px] text-muted">When money in this category arrives that month, it stops counting as expected.</p>
      </fieldset>

      {error && <ErrorText>{error}</ErrorText>}

      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? 'Saving…' : 'Save'}
      </button>

      {entry && (
        <ConfirmDelete
          label="Delete expected income"
          busy={busy}
          onConfirm={handleDelete}
          question={`Delete “${entry.name}”? Payments that already arrived stay as they are.`}
        />
      )}
    </form>
  )
}

export default ExpectedIncomeForm
