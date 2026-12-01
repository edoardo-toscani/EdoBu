// Splitting one transaction into parts, each with its own category.
// Shows live how much is still left to assign; Save only works once it adds up.
import { TYPE_LABELS } from '../lib/categories'
import { formatMoney } from '../lib/format'
import { remainingCents, type PartDraft } from '../lib/splits'
import type { Category, CategoryType } from '../lib/types'
import { focusRing } from './ui'

type Props = {
  parts: PartDraft[]
  onChange: (parts: PartDraft[]) => void
  options: Category[] // categories that fit the direction
  total: number | null // the transaction's amount, or null while it isn't a valid number
}

const TYPES = Object.keys(TYPE_LABELS) as CategoryType[]

const smallField = `rounded-md border border-grid bg-paper px-2 py-2 text-base text-graphite ${focusRing}`

function SplitEditor({ parts, onChange, options, total }: Props) {
  const update = (key: number, change: Partial<PartDraft>) =>
    onChange(parts.map((p) => (p.key === key ? { ...p, ...change } : p)))
  const remove = (key: number) => onChange(parts.filter((p) => p.key !== key))
  const add = () => {
    // Pre-fill the new part with whatever is still unassigned
    const left = remainingCents(parts, total)
    const amountText = left && left > 0 ? (left / 100).toFixed(2).replace('.', ',') : ''
    onChange([...parts, { key: Date.now(), amountText, categoryId: null, note: '' }])
  }

  const left = remainingCents(parts, total)

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm text-pencil">Parts</legend>

      {parts.map((p, i) => (
        <div key={p.key} className="flex flex-col gap-2 border-b border-grid pb-3">
          <div className="flex items-center gap-2">
            <label className="flex w-28 shrink-0 items-center gap-1">
              <span className="sr-only">Amount of part {i + 1}</span>
              <span className="text-pencil" aria-hidden="true">
                €
              </span>
              <input
                inputMode="decimal"
                placeholder="0,00"
                value={p.amountText}
                onChange={(e) => update(p.key, { amountText: e.target.value })}
                className={`money w-full ${smallField}`}
              />
            </label>
            <label className="min-w-0 flex-1">
              <span className="sr-only">Category of part {i + 1}</span>
              <select
                value={p.categoryId ?? ''}
                onChange={(e) => update(p.key, { categoryId: e.target.value || null })}
                className={`w-full ${smallField}`}
              >
                <option value="">Uncategorized</option>
                {TYPES.map((type) => {
                  const list = options.filter((c) => c.type === type)
                  return list.length === 0 ? null : (
                    <optgroup key={type} label={TYPE_LABELS[type]}>
                      {list.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </optgroup>
                  )
                })}
              </select>
            </label>
            {parts.length > 2 && (
              <button
                type="button"
                onClick={() => remove(p.key)}
                aria-label={`Remove part ${i + 1}`}
                className={`flex size-10 shrink-0 items-center justify-center rounded-md text-xl text-pencil hover:bg-grid/60 ${focusRing}`}
              >
                ×
              </button>
            )}
          </div>
          <label>
            <span className="sr-only">Note for part {i + 1}</span>
            <input
              value={p.note}
              onChange={(e) => update(p.key, { note: e.target.value })}
              placeholder="Note (optional), e.g. Gift for Romane"
              className={`w-full text-sm ${smallField}`}
            />
          </label>
        </div>
      ))}

      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={add} className={`rounded px-1 text-ink underline-offset-4 hover:underline ${focusRing}`}>
          + Add part
        </button>
        {/* Live check: is everything assigned? */}
        <p aria-live="polite" className="text-sm">
          {left === null ? (
            <span className="text-pencil">Enter every amount</span>
          ) : left === 0 ? (
            <span className="font-semibold text-ink">✓ Adds up</span>
          ) : left > 0 ? (
            <span className="text-pencil">{formatMoney(left / 100)} left to assign</span>
          ) : (
            <span className="font-semibold text-graphite">{formatMoney(-left / 100)} too much</span>
          )}
        </p>
      </div>
    </fieldset>
  )
}

export default SplitEditor
