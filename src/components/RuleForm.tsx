// Create or edit a rule: "if the description contains X -> category Y".
import { useState, type FormEvent } from 'react'
import { TYPE_LABELS } from '../lib/categories'
import { deleteRule, saveRule } from '../lib/rules'
import type { Category, CategoryType, Rule } from '../lib/types'
import ConfirmDelete from './ConfirmDelete'
import ErrorText from './ErrorText'
import { fieldClass, primaryButton } from './ui'

type Props = {
  rule: Rule | null // null = creating a new one
  categories: Category[]
  onDone: (message: string) => void
}

const TYPES = Object.keys(TYPE_LABELS) as CategoryType[]

function RuleForm({ rule, categories, onDone }: Props) {
  const [matchText, setMatchText] = useState(rule?.match_text ?? '')
  const [categoryId, setCategoryId] = useState(rule?.category_id ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const text = matchText.trim()
    if (!text) return setError('Type the text to look for, like Glovo.')
    if (!categoryId) return setError('Pick the category it should go in.')
    setBusy(true)
    const problem = await saveRule(rule?.id ?? null, { match_text: text, category_id: categoryId })
    setBusy(false)
    if (problem) return setError(problem)
    onDone('Saved')
  }

  async function handleDelete() {
    if (!rule) return
    setBusy(true)
    const problem = await deleteRule(rule.id)
    setBusy(false)
    if (problem) return setError(problem)
    onDone('Deleted')
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1">
        <span className="text-sm text-pencil">When the bank description contains</span>
        <input
          value={matchText}
          onChange={(e) => setMatchText(e.target.value)}
          autoFocus={!rule}
          placeholder="e.g. Glovo"
          className={fieldClass}
        />
        <span className="text-[13px] text-pencil">Upper or lower case doesn't matter.</span>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm text-pencil">Put it in</span>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={fieldClass}>
          <option value="" disabled>
            Pick a category
          </option>
          {TYPES.map((type) => (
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

      {error && <ErrorText>{error}</ErrorText>}

      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? 'Saving…' : 'Save'}
      </button>

      {rule && (
        <ConfirmDelete
          label="Delete rule"
          busy={busy}
          onConfirm={handleDelete}
          question={`Delete the rule for “${rule.match_text}”? Transactions already sorted keep their category.`}
        />
      )}
    </form>
  )
}

export default RuleForm
