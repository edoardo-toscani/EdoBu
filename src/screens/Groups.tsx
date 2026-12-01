// Settings -> Groups: my spending groups (e.g. "Food out") and what's in each.
import { useCallback, useState } from 'react'
import GroupForm from '../components/GroupForm'
import Sheet from '../components/Sheet'
import { focusRing, secondaryButton } from '../components/ui'
import { groupColour } from '../lib/groups'
import type { Category, Group } from '../lib/types'

type Props = { groups: Group[]; categories: Category[]; onChanged: (message: string) => void }

function Groups({ groups, categories, onChanged }: Props) {
  const [editing, setEditing] = useState<Group | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const ungrouped = categories.filter((c) => c.type === 'expense' && !c.group_id)

  return (
    <div className="flex flex-col gap-6">
      <a href="#/settings" className={`self-start rounded text-ink ${focusRing}`}>
        ‹ Settings
      </a>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Groups</h1>
        <button onClick={() => setEditing('new')} className={secondaryButton}>
          New group
        </button>
      </div>
      <p className="text-pencil">Groups add up related expense categories on the dashboard, like Food out or Leisure.</p>

      {groups.length === 0 ? (
        <p className="squared rounded-lg border border-grid px-5 py-8 text-pencil">
          No groups yet. Tap New group to add one, like Food out.
        </p>
      ) : (
        <ul className="border-t border-grid">
          {groups.map((g) => {
            const members = categories.filter((c) => c.group_id === g.id)
            return (
              <li key={g.id} className="border-b border-grid">
                <button onClick={() => setEditing(g)} className={`flex w-full items-center gap-3 rounded-md py-3 text-left ${focusRing}`}>
                  <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: groupColour(g) }} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{g.name}</span>
                    <span className="block truncate text-[13px] text-pencil">
                      {members.length ? members.map((c) => c.name).join(', ') : 'No categories yet'}
                    </span>
                  </span>
                  <span className="text-pencil" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {ungrouped.length > 0 && (
        <p className="text-[13px] text-pencil">
          Expense categories without a group: {ungrouped.map((c) => c.name).join(', ')}.
        </p>
      )}

      {editing && (
        <Sheet title={editing === 'new' ? 'New group' : 'Edit group'} onClose={close}>
          <GroupForm
            group={editing === 'new' ? null : editing}
            groups={groups}
            categories={categories}
            onDone={(message) => {
              setEditing(null)
              onChanged(message)
            }}
          />
        </Sheet>
      )}
    </div>
  )
}

export default Groups
