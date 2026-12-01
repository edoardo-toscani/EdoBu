// Settings -> Categories: all my categories grouped by type. Tap one to edit it.
import { useCallback, useState } from 'react'
import CategoryForm from '../components/CategoryForm'
import Sheet from '../components/Sheet'
import { focusRing, rowButton, secondaryButton } from '../components/ui'
import CategoryBadge from '../components/CategoryBadge'
import { TYPE_LABELS } from '../lib/categories'
import type { Category, CategoryType, Group } from '../lib/types'

type Props = { categories: Category[]; groups: Group[]; onChanged: (message: string) => void }

const TYPES = Object.keys(TYPE_LABELS) as CategoryType[]

function Categories({ categories, groups, onChanged }: Props) {
  const groupName = new Map(groups.map((g) => [g.id, g.name]))
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])

  return (
    <div className="flex flex-col gap-[14px]">
      <a href="#/settings" className={`self-start rounded text-accent ${focusRing}`}>
        ‹ Settings
      </a>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Categories</h1>
        <button onClick={() => setEditing('new')} className={secondaryButton}>
          New category
        </button>
      </div>

      {TYPES.map((type) => {
        const list = categories.filter((c) => c.type === type)
        return (
          <section key={type} className="card px-[18px] pt-3.5 pb-1.5">
            <h2 className="text-xs font-medium text-muted">{TYPE_LABELS[type]}</h2>
            {list.length === 0 ? (
              <p className="py-3 text-muted">None yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {list.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => setEditing(c)}
                      className={rowButton}
                    >
                      <CategoryBadge category={c} size={36} />
                      <span className="flex-1 text-sm font-medium">{c.name}</span>
                      {c.group_id && <span className="text-[13px] text-muted">{groupName.get(c.group_id)}</span>}
                      <span className="text-muted" aria-hidden="true">
                        ›
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}

      {editing && (
        <Sheet title={editing === 'new' ? 'New category' : 'Edit category'} onClose={close}>
          <CategoryForm
            category={editing === 'new' ? null : editing}
            groups={groups}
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

export default Categories
