// Create or edit a category: name, type, spending group and icon. Delete is here too.
// (Its colour comes from its group, so there's no colour picker here.)
import { useState, type FormEvent } from 'react'
import { TYPE_HINTS, TYPE_LABELS, countUsage, deleteCategory, saveCategory } from '../lib/categories'
import { groupColour } from '../lib/groups'
import { ICON_NAMES, iconFor } from '../lib/icons'
import { IconSvg } from './CategoryBadge'
import type { Category, CategoryType, Group } from '../lib/types'
import ConfirmDelete from './ConfirmDelete'
import ErrorText from './ErrorText'
import { fieldClass, focusRing, primaryButton } from './ui'

type Props = {
  category: Category | null // null = creating a new one
  groups: Group[]
  onDone: (message: string) => void
}

const TYPES = Object.keys(TYPE_LABELS) as CategoryType[]

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function CategoryForm({ category, groups, onDone }: Props) {
  const [name, setName] = useState(category?.name ?? '')
  const [type, setType] = useState<CategoryType>(category?.type ?? 'expense')
  const [icon, setIcon] = useState(category ? iconFor(category) : 'dots')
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
      icon,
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
        <span className="text-sm text-muted">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} autoFocus={!category} className={fieldClass} />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm text-muted">Type</legend>
        {TYPES.map((t) => (
          <label
            key={t}
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-2.5 has-checked:border-accent has-checked:bg-accent/5"
          >
            <input
              type="radio"
              name="type"
              value={t}
              checked={type === t}
              onChange={() => setType(t)}
              className="mt-1 accent-(--color-accent)"
            />
            <span>
              <span className="block font-semibold">{TYPE_LABELS[t]}</span>
              <span className="block text-[13px] text-muted">{TYPE_HINTS[t]}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {/* Spending group: only for expenses. One tap, like picking a category. */}
      {type === 'expense' && (
        <fieldset>
          <legend className="mb-2 text-sm text-muted">Group</legend>
          <div className="flex flex-wrap gap-2">
            {[...groups, null].map((g) => (
              <button
                key={g?.id ?? 'none'}
                type="button"
                aria-pressed={groupId === (g?.id ?? null)}
                onClick={() => setGroupId(g?.id ?? null)}
                className={`flex items-center gap-2 rounded-full border border-line px-3 py-1.5 text-sm text-fg aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:font-semibold aria-pressed:text-accent ${focusRing}`}
              >
                {g && <span className="size-2.5 rounded-full" style={{ backgroundColor: groupColour(g) }} aria-hidden="true" />}
                {g ? g.name : 'No group'}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[13px] text-muted">Create or rename groups in Settings → Groups.</p>
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-2 text-sm text-muted">Icon</legend>
        <div className="grid grid-cols-7 gap-2">
          {ICON_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              aria-label={name}
              aria-pressed={icon === name}
              onClick={() => setIcon(name)}
              className={`press grid aspect-square place-items-center rounded-xl bg-raised text-muted aria-pressed:bg-accent/20 aria-pressed:text-accent aria-pressed:ring-1 aria-pressed:ring-accent ${focusRing}`}
            >
              <IconSvg name={name} className="size-5" />
            </button>
          ))}
        </div>
        {type === 'expense' && <p className="mt-2 text-[13px] text-muted">Its colour comes from its group.</p>}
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
