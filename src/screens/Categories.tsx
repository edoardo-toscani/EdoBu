// Settings -> Categories: all my categories grouped by type. Tap one to edit it.
import { useCallback, useState } from 'react'
import CategoryForm from '../components/CategoryForm'
import Sheet from '../components/Sheet'
import { focusRing, secondaryButton } from '../components/ui'
import { TYPE_LABELS, categoryColour } from '../lib/categories'
import type { Category, CategoryType, Group } from '../lib/types'

type Props = { categories: Category[]; groups: Group[]; onChanged: (message: string) => void }

const TYPES = Object.keys(TYPE_LABELS) as CategoryType[]

function Categories({ categories, groups, onChanged }: Props) {
  const groupName = new Map(groups.map((g) => [g.id, g.name]))
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])

  return (
    <div className="flex flex-col gap-6">
      <a href="#/settings" className={`self-start rounded text-ink ${focusRing}`}>
        ‹ Settings
      </a>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Categories</h1>
        <button onClick={() => setEditing('new')} className={secondaryButton}>
          New category
        </button>
      </div>

      {TYPES.map((type) => {
        const list = categories.filter((c) => c.type === type)
        return (
          <section key={type}>
            <h2 className="border-b border-grid pb-1 text-lg font-semibold">{TYPE_LABELS[type]}</h2>
            {list.length === 0 ? (
              <p className="py-3 text-pencil">None yet.</p>
            ) : (
              <ul>
                {list.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => setEditing(c)}
                      className={`flex w-full items-center gap-3 rounded-md py-3 text-left ${focusRing}`}
                    >
                      <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: categoryColour(c) }} aria-hidden="true" />
                      <span className="flex-1">{c.name}</span>
                      {c.group_id && <span className="text-[13px] text-pencil">{groupName.get(c.group_id)}</span>}
                      <span className="text-pencil" aria-hidden="true">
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
            categories={categories}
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
