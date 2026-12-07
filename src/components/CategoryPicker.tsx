// Picking a category, EdoBu style (instead of the phone's grey built-in dropdown):
// a field showing the current choice with its icon; tapping it opens a sheet with a
// search box and every category grouped by type, each with its icon, the current one
// ticked. Used by Activity's filter, rules, split parts and the import preview.
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckIcon, ChevronDownIcon, Squares2X2Icon, TagIcon } from '@heroicons/react/24/outline'
import { TYPE_LABELS } from '../lib/categories'
import type { Category, CategoryType } from '../lib/types'
import CategoryBadge from './CategoryBadge'
import Sheet from './Sheet'
import { fieldClass, focusRing } from './ui'

/** A choice that isn't a category, e.g. "All categories" or "Uncategorized". */
export type PickerExtra = { value: string; label: string; icon: 'all' | 'none' }

type Props = {
  value: string // a category id, an extra's value, or '' for nothing picked yet
  onChange: (value: string) => void
  categories: Category[] // the ones to offer
  extras?: PickerExtra[] // shown first
  title: string // the sheet's title and the field's accessible name, e.g. "Category"
  placeholder?: string // when nothing is picked
  small?: boolean // the compact field (split parts, import rows)
}

const TYPES = Object.keys(TYPE_LABELS) as CategoryType[]

function ExtraIcon({ icon, size }: { icon: PickerExtra['icon']; size: number }) {
  const Icon = icon === 'all' ? Squares2X2Icon : TagIcon
  return (
    <span className="grid shrink-0 place-items-center rounded-xl bg-raised text-muted" style={{ width: size, height: size }} aria-hidden="true">
      <Icon className="size-4" />
    </span>
  )
}

function CategoryPicker({ value, onChange, categories, extras = [], title, placeholder = 'Pick a category', small }: Props) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const category = categories.find((c) => c.id === value)
  const extra = extras.find((e) => e.value === value)
  const query = search.trim().toLowerCase()
  const matches = (name: string) => !query || name.toLowerCase().includes(query)

  function pick(next: string) {
    onChange(next)
    setOpen(false)
    setSearch('')
  }

  const row = (key: string, label: string, icon: React.ReactNode, selected: boolean) => (
    <li key={key}>
      <button
        type="button"
        onClick={() => pick(key)}
        aria-pressed={selected}
        className={`press flex w-full items-center gap-3 rounded-[14px] px-2 py-2 text-left aria-pressed:bg-accent/10 ${focusRing}`}
      >
        {icon}
        <span className={`min-w-0 flex-1 truncate text-[15px] ${selected ? 'font-semibold text-accent' : ''}`}>{label}</span>
        {selected && <CheckIcon className="size-5 shrink-0 text-accent" aria-hidden="true" />}
      </button>
    </li>
  )

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${title}: ${extra?.label ?? category?.name ?? placeholder}`}
        className={
          small
            ? `press flex w-full items-center gap-2 rounded-xl border border-line bg-raised px-2 py-1.5 text-left text-sm ${focusRing}`
            : `${fieldClass} press flex items-center gap-2 text-left`
        }
      >
        {category ? <CategoryBadge category={category} size={small ? 24 : 26} /> : extra ? <ExtraIcon icon={extra.icon} size={small ? 24 : 26} /> : null}
        <span className={`min-w-0 flex-1 truncate ${category || extra ? '' : 'text-muted'}`}>{extra?.label ?? category?.name ?? placeholder}</span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted" aria-hidden="true" />
      </button>

      {/* On top of everything, even when the field is inside another sheet */}
      {open &&
        createPortal(
          <Sheet title={title} onClose={() => (setOpen(false), setSearch(''))}>
            <div className="flex flex-col gap-3">
              {categories.length > 8 && (
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search categories"
                  aria-label="Search categories"
                  className={fieldClass}
                />
              )}
              {extras.some((e) => matches(e.label)) && (
                <ul className="flex flex-col gap-0.5">
                  {extras.filter((e) => matches(e.label)).map((e) => row(e.value, e.label, <ExtraIcon icon={e.icon} size={34} />, e.value === value))}
                </ul>
              )}
              {TYPES.map((type) => {
                const list = categories.filter((c) => c.type === type && matches(c.name))
                if (list.length === 0) return null
                return (
                  <section key={type}>
                    <h3 className="mb-1 px-2 text-xs font-medium text-muted">{TYPE_LABELS[type]}</h3>
                    <ul className="flex flex-col gap-0.5">
                      {list.map((c) => row(c.id, c.name, <CategoryBadge category={c} size={34} />, c.id === value))}
                    </ul>
                  </section>
                )
              })}
              {query && !extras.some((e) => matches(e.label)) && !categories.some((c) => matches(c.name)) && (
                <p className="px-2 text-[14px] text-muted">No category called “{search.trim()}”.</p>
              )}
            </div>
          </Sheet>,
          document.body,
        )}
    </>
  )
}

export default CategoryPicker
