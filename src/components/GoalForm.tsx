// Create or edit a savings goal: name, target, an optional "by" month, what's
// already saved, and which savings category fills it automatically.
import { useState, type FormEvent } from 'react'
import { amountForInput, parseAmount } from '../lib/format'
import { deleteGoal, saveGoal, type SavingsGoal } from '../lib/goals'
import type { Category } from '../lib/types'
import CategoryBadge from './CategoryBadge'
import ConfirmDelete from './ConfirmDelete'
import ErrorText from './ErrorText'
import { fieldClass, focusRing, haptic, primaryButton } from './ui'

type Props = { goal: SavingsGoal | null; categories: Category[]; onDone: (message: string) => void }

const chipClass = `press flex items-center gap-2 rounded-full border border-transparent bg-raised py-1 pr-3 pl-1 text-sm text-fg aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:font-semibold aria-pressed:text-accent ${focusRing}`

function GoalForm({ goal, categories, onDone }: Props) {
  const savingsCategories = categories.filter((c) => c.type === 'transfer')
  const [name, setName] = useState(goal?.name ?? '')
  const [targetText, setTargetText] = useState(goal ? amountForInput(goal.target) : '')
  const [by, setBy] = useState(goal?.target_date?.slice(0, 7) ?? '')
  const [startText, setStartText] = useState(goal && goal.starting_amount ? amountForInput(goal.starting_amount) : '')
  const [categoryId, setCategoryId] = useState<string | null>(
    goal ? goal.category_id : (savingsCategories.find((c) => c.name === 'Savings')?.id ?? null),
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const target = parseAmount(targetText)
    const starting = startText.trim() ? parseAmount(startText) : 0
    if (!name.trim()) return setError('Give the goal a name, like Moving-out fund.')
    if (target === null) return setError('Enter the amount you want to reach, like 3000.')
    if (starting === null) return setError('“Already saved” should be an amount, like 250, or empty.')
    setBusy(true)
    const problem = await saveGoal(goal?.id ?? null, {
      name: name.trim(),
      target,
      target_date: by ? `${by}-01` : null,
      starting_amount: starting,
      category_id: categoryId,
    })
    setBusy(false)
    if (problem) return setError(problem)
    haptic()
    onDone(goal ? 'Saved' : 'Goal created')
  }

  async function handleDelete() {
    if (!goal) return
    setBusy(true)
    const problem = await deleteGoal(goal.id)
    setBusy(false)
    if (problem) return setError(problem)
    haptic()
    onDone('Goal deleted')
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Moving-out fund" className={fieldClass} />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-muted">Target</span>
        <span className="flex items-center gap-2 rounded-[18px] border border-line bg-raised px-4 focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/40">
          <span className="text-2xl font-semibold text-muted" aria-hidden="true">
            €
          </span>
          <input
            inputMode="decimal"
            placeholder="3000"
            value={targetText}
            onChange={(e) => setTargetText(e.target.value)}
            className={`${fieldClass} border-0! bg-transparent! px-0! text-2xl font-bold focus-visible:ring-0!`}
          />
        </span>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">By (optional)</span>
          <input type="month" value={by} onChange={(e) => setBy(e.target.value)} className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-muted">Already saved</span>
          <input inputMode="decimal" placeholder="0" value={startText} onChange={(e) => setStartText(e.target.value)} className={fieldClass} />
        </label>
      </div>
      <p className="-mt-3 text-[13px] text-muted">With a date, EdoBu tells you how much to put aside each month and whether you’re on track.</p>

      <fieldset>
        <legend className="mb-2 text-sm text-muted">Fills up from</legend>
        <div className="flex flex-wrap gap-2">
          {savingsCategories.map((c) => (
            <button key={c.id} type="button" aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)} className={chipClass}>
              <CategoryBadge category={c} size={26} />
              {c.name}
            </button>
          ))}
          <button type="button" aria-pressed={categoryId === null} onClick={() => setCategoryId(null)} className={`${chipClass} pl-3!`}>
            Only by hand
          </button>
        </div>
        <p className="mt-2 text-[13px] text-muted">
          Money you sort into this category from now on (e.g. moving money to an N26 Space) counts towards the goal automatically. You can
          also add money by hand.
        </p>
      </fieldset>

      {error && <ErrorText>{error}</ErrorText>}

      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? 'Saving…' : goal ? 'Save' : 'Create goal'}
      </button>

      {goal && (
        <ConfirmDelete
          label="Delete goal"
          busy={busy}
          onConfirm={handleDelete}
          question={`Delete “${goal.name}”? Your transactions stay as they are; only the goal and money added by hand to it go.`}
        />
      )}
    </form>
  )
}

export default GoalForm
