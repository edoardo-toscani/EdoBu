// Create or edit a spending group: name and colour, plus which categories are in it.
import { useState, type FormEvent } from 'react'
import { COLOUR_SLOTS, categoryColour } from '../lib/categories'
import { deleteGroup, saveGroup } from '../lib/groups'
import type { Category, Group } from '../lib/types'
import ConfirmDelete from './ConfirmDelete'
import ErrorText from './ErrorText'
import { fieldClass, focusRing, primaryButton } from './ui'

type Props = {
  group: Group | null // null = creating a new one
  groups: Group[]
  categories: Category[]
  onDone: (message: string) => void
}

// Plain names for the 8 palette slots, so screen readers can say them
const COLOUR_NAMES = ['Blue', 'Orange', 'Teal', 'Yellow', 'Pink', 'Green', 'Purple', 'Red']

function GroupForm({ group, groups, categories, onDone }: Props) {
  const [name, setName] = useState(group?.name ?? '')
  const [color, setColor] = useState(group?.color ?? '1')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const members = group ? categories.filter((c) => c.group_id === group.id) : []

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return setError('Give the group a name.')
    setBusy(true)
    const problem = await saveGroup(group?.id ?? null, { name: trimmed, color }, groups)
    setBusy(false)
    if (problem) return setError(problem)
    onDone('Saved')
  }

  async function handleDelete() {
    if (!group) return
    setBusy(true)
    const problem = await deleteGroup(group.id)
    setBusy(false)
    if (problem) return setError(problem)
    onDone('Deleted')
  }

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1">
        <span className="text-sm text-pencil">Name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus={!group}
          placeholder="e.g. Food out"
          className={fieldClass}
        />
      </label>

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

      {group && (
        <section>
          <h3 className="mb-2 text-sm text-pencil">Categories in this group</h3>
          {members.length === 0 ? (
            <p className="text-pencil">None yet.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {members.map((c) => (
                <li key={c.id} className="flex items-center gap-2 rounded-full border border-grid px-3 py-1 text-sm">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: categoryColour(c) }} aria-hidden="true" />
                  {c.name}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[13px] text-pencil">To move a category, open it in Settings → Categories.</p>
        </section>
      )}

      {error && <ErrorText>{error}</ErrorText>}

      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? 'Saving…' : 'Save'}
      </button>

      {group && (
        <ConfirmDelete
          label="Delete group"
          busy={busy}
          onConfirm={handleDelete}
          question={`Delete “${group.name}”? Its ${members.length} ${members.length === 1 ? 'category stays but has' : 'categories stay but have'} no group. This can't be undone.`}
        />
      )}
    </form>
  )
}

export default GroupForm
