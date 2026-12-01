// Create or edit a category: name, type, spending group and colour. Delete is here too.
import { useState, type FormEvent } from 'react'
import {
  COLOUR_SLOTS,
  TYPE_HINTS,
  TYPE_LABELS,
  countUsage,
  deleteCategory,
  leastUsedColour,
  saveCategory,
} from '../lib/categories'
import { groupColour } from '../lib/groups'
import type { Category, CategoryType, Group } from '../lib/types'
import ConfirmDelete from './ConfirmDelete'
import ErrorText from './ErrorText'
import { fieldClass, focusRing, primaryButton } from './ui'

type Props = {
  category: Category | null // null = creating a new one
  categories: Category[]
  groups: Group[]
  onDone: (message: string) => void
}

// Plain names for the 8 palette slots, so screen readers can say them
const COLOUR_NAMES = ['Blue', 'Orange', 'Teal', 'Yellow', 'Pink', 'Green', 'Purple', 'Red']
const TYPES = Object.keys(TYPE_LABELS) as CategoryType[]

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function CategoryForm({ category, categories, groups, onDone }: Props) {
  const [name, setName] = useState(category?.name ?? '')
  const [type, setType] = useState<CategoryType>(category?.type ?? 'expense')
  const [color, setColor] = useState(category?.color ?? leastUsedColour(categories))
  const [groupId, setGroupId] = useState<string | null>(category?.group_id ?? null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [usage, setUsage] = useState<{ transactions: number; rules: number } | null>(null)

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError('Give the category a name.')
    setBusy(true)
    const problem = await saveCategory(category?.id ?? null, {
      name: trimmed,
      type,
      color,
      group_id: type === 'expense' ? groupId : null, // only expenses have a group
    })
    setBusy(false)
    if (problem) return setError(problem)
    onDone('Saved')
  }

  async function handleDelete() {
    if (!category) return
    setBusy(true)
    const problem = await deleteCategory(category.id)
    setBusy(false)
    if (problem) return setError(problem)
    onDone('Deleted')
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1">
        <span className="text-sm text-pencil">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus={!category} className={fieldClass} />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm text-pencil">Type</legend>
        {TYPES.map((t) => (
          <label
            key={t}
            className="flex cursor-pointer items-start gap-3 rounded-md border border-grid px-3 py-2.5 has-checked:border-ink has-checked:bg-ink/5"
          >
            <input
              type="radio"
              name="type"
              value={t}
              checked={type === t}
              onChange={() => setType(t)}
              className="mt-1 accent-(--color-ink)"
            />
            <span>
              <span className="block font-semibold">{TYPE_LABELS[t]}</span>
              <span className="block text-[13px] text-pencil">{TYPE_HINTS[t]}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {/* Spending group: only for expenses. One tap, like picking a category. */}
      {type === 'expense' && (
        <fieldset>
          <legend className="mb-2 text-sm text-pencil">Group</legend>
          <div className="flex flex-wrap gap-2">
            {[...groups, null].map((g) => (
              <button
                key={g?.id ?? 'none'}
                type="button"
                aria-pressed={groupId === (g?.id ?? null)}
                onClick={() => setGroupId(g?.id ?? null)}
                className={`flex items-center gap-2 rounded-full border border-grid px-3 py-1.5 text-sm text-graphite aria-pressed:border-ink aria-pressed:bg-ink/10 aria-pressed:font-semibold aria-pressed:text-ink ${focusRing}`}
              >
                {g && <span className="size-2.5 rounded-full" style={{ backgroundColor: groupColour(g) }} aria-hidden="true" />}
                {g ? g.name : 'No group'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[13px] text-pencil">Create or rename groups in Settings → Groups.</p>
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-2 text-sm text-pencil">Colour</legend>
        <div className="flex flex-wrap gap-3">
          {COLOUR_SLOTS.map((slot, i) => (
            <button
              key={slot}
              type="button"
              aria-label={COLOUR_NAMES[i]}
              aria-pressed={color === slot}
              onClick={() => setColor(slot)}
              className={`size-10 rounded-full ring-offset-2 ring-offset-paper aria-pressed:ring-2 aria-pressed:ring-graphite ${focusRing}`}
              style={{ backgroundColor: `var(--color-cat-${slot})` }}
            />
          ))}
        </div>
      </fieldset>

      {error && <ErrorText>{error}</ErrorText>}

      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? 'Saving…' : 'Save'}
      </button>

      {category && (
        <ConfirmDelete
          label="Delete category"
          busy={busy}
          onOpen={() => countUsage(category.id).then(setUsage)}
          onConfirm={handleDelete}
          question={
            <>
              Delete “{category.name}”?{' '}
              {usage
                ? `${plural(usage.transactions, 'transaction')} will become Uncategorized, and ${plural(usage.rules, 'rule')} will be deleted. `
                : 'Checking what uses it… '}
              This can't be undone.
            </>
          }
        />
      )}
    </form>
  )
}

export default CategoryForm
