// Create or edit a budget: pick a group or a category, and a monthly amount.
import { useState, type FormEvent } from 'react'
import { deleteBudget, saveBudget } from '../lib/budgets'
import { parseAmount, amountForInput } from '../lib/format'
import { groupColour } from '../lib/groups'
import type { Budget, Category, Group } from '../lib/types'
import CategoryBadge from './CategoryBadge'
import ConfirmDelete from './ConfirmDelete'
import ErrorText from './ErrorText'
import { fieldClass, focusRing, haptic, primaryButton } from './ui'

type Props = {
  budget: Budget | null // null = creating a new one
  budgets: Budget[] // existing ones, so a group/category isn't offered twice
  categories: Category[]
  groups: Group[]
  onDone: (message: string) => void
}

type Kind = 'group' | 'category'

const chipClass = `press flex items-center gap-2 rounded-full border border-transparent bg-raised py-1 pr-3 pl-1 text-sm text-fg aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:font-semibold aria-pressed:text-accent ${focusRing}`

function BudgetForm({ budget, budgets, categories, groups, onDone }: Props) {
  const [kind, setKind] = useState<Kind>(budget?.category_id ? 'category' : 'group')
  const [targetId, setTargetId] = useState<string | null>(budget?.group_id ?? budget?.category_id ?? null)
  const [amountText, setAmountText] = useState(budget ? amountForInput(budget.amount) : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Groups/categories that don't have a budget yet (plus the one being edited)
  const taken = new Set(budgets.filter((b) => b.id !== budget?.id).map((b) => b.group_id ?? b.category_id))
  const freeGroups = groups.filter((g) => !taken.has(g.id))
  const freeCategories = categories.filter((c) => c.type === 'expense' && !taken.has(c.id))

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const amount = parseAmount(amountText)
    if (!targetId) return setError(`Pick a ${kind} for this budget.`)
    if (amount === null) return setError('Enter a monthly amount above zero, like 80.')
    setBusy(true)
    const problem = await saveBudget(budget?.id ?? null, {
      group_id: kind === 'group' ? targetId : null,
      category_id: kind === 'category' ? targetId : null,
      amount,
    })
    setBusy(false)
    if (problem) return setError(problem)
    haptic()
    onDone('Saved')
  }

  async function handleDelete() {
    if (!budget) return
    setBusy(true)
    const problem = await deleteBudget(budget.id)
    setBusy(false)
    if (problem) return setError(problem)
    haptic()
    onDone('Deleted')
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-5">
      {/* Group or category */}
      <div role="radiogroup" aria-label="Budget for" className="grid grid-cols-2 rounded-[14px] bg-raised p-[3px]">
        {(['group', 'category'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => {
              setKind(k)
              setTargetId(null)
            }}
            className={`rounded-[11px] py-2 text-sm font-semibold text-muted aria-checked:bg-[#1e3a8a] aria-checked:text-white ${focusRing}`}
          >
            {k === 'group' ? 'A group' : 'A category'}
          </button>
        ))}
      </div>

      <fieldset>
        <legend className="mb-2 text-sm text-muted">{kind === 'group' ? 'Group' : 'Category'}</legend>
        <div className="flex flex-wrap gap-2">
          {kind === 'group'
            ? freeGroups.map((g) => (
                <button key={g.id} type="button" aria-pressed={targetId === g.id} onClick={() => setTargetId(g.id)} className={chipClass}>
                  <span className="size-[26px] rounded-full" style={{ background: groupColour(g) }} aria-hidden="true" />
                  {g.name}
                </button>
              ))
            : freeCategories.map((c) => (
                <button key={c.id} type="button" aria-pressed={targetId === c.id} onClick={() => setTargetId(c.id)} className={chipClass}>
                  <CategoryBadge category={c} size={26} />
                  {c.name}
                </button>
              ))}
        </div>
        {(kind === 'group' ? freeGroups : freeCategories).length === 0 && (
          <p className="text-[13px] text-muted">Every {kind} already has a budget.</p>
        )}
      </fieldset>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Monthly limit</span>
        <span className="flex items-center gap-2 rounded-[18px] border border-line bg-raised px-4 focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/40">
          <span className="text-2xl font-semibold text-muted" aria-hidden="true">
            €
          </span>
          <input
            inputMode="decimal"
            placeholder="80"
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            className={`${fieldClass} border-0! bg-transparent! px-0! text-2xl font-bold focus-visible:ring-0!`}
          />
        </span>
      </label>

      {error && <ErrorText>{error}</ErrorText>}

      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? 'Saving…' : 'Save'}
      </button>

      {budget && (
        <ConfirmDelete
          label="Delete budget"
          busy={busy}
          onConfirm={handleDelete}
          question="Delete this budget? Your transactions stay as they are."
        />
      )}
    </form>
  )
}

export default BudgetForm
