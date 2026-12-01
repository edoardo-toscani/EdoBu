// "To review": payments the bank sync wasn't sure about (new shops, money to or
// from people). One tap on a category sorts it; "Looks right" keeps the guess;
// "More" opens the full detail (note, split, edit). Sorted payments teach the
// memory, so the same shop gets sorted by itself next time.
import { useEffect, useState } from 'react'
import { CheckIcon, InboxIcon } from '@heroicons/react/24/outline'
import CategoryBadge, { IconSvg } from '../components/CategoryBadge'
import ErrorText from '../components/ErrorText'
import ScreenHeader from '../components/ScreenHeader'
import { SkeletonRows } from '../components/Skeleton'
import { focusRing, haptic } from '../components/ui'
import { markReviewed } from '../lib/bank'
import { categoriesFor, categoryColour } from '../lib/categories'
import { fetchCategoryUsage, fetchToReview } from '../lib/data'
import { dayLabel, formatTransactionAmount, toISODate } from '../lib/format'
import { iconFor } from '../lib/icons'
import type { Category, Transaction } from '../lib/types'

type Props = {
  categories: Category[]
  version: number
  onOpen: (t: Transaction) => void
  onChanged: (message: string) => void
}

function Review({ categories, version, onOpen, onChanged }: Props) {
  const [items, setItems] = useState<Transaction[] | null>(null)
  const [usage, setUsage] = useState<Map<string, number>>(new Map())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState('')

  useEffect(() => {
    const since = new Date()
    since.setMonth(since.getMonth() - 4)
    Promise.all([fetchToReview(), fetchCategoryUsage(toISODate(since))])
      .then(([list, used]) => {
        setItems(list)
        setUsage(used)
      })
      .catch((e: Error) => setError(`Couldn’t load the list: ${e.message}. Check your connection and reload the page.`))
  }, [version])

  async function choose(t: Transaction, categoryId: string | null) {
    setSaving(t.id)
    setError('')
    const problem = await markReviewed(t.id, categoryId)
    setSaving('')
    if (problem) return setError(problem)
    haptic()
    setItems((list) => (list ?? []).filter((i) => i.id !== t.id))
    const name = categories.find((c) => c.id === categoryId)?.name
    onChanged(name ? `Sorted as ${name}` : 'Marked as reviewed')
  }

  return (
    <div className="flex flex-col gap-[14px]">
      <ScreenHeader title="To review" />
      <p className="-mt-1 text-[13px] text-muted">
        Payments the sync wasn’t sure about. Tap a category to sort one. EdoBu remembers it for next time.
      </p>

      {error && <ErrorText>{error}</ErrorText>}
      {!items && !error && (
        <div className="card p-[18px]">
          <SkeletonRows count={4} />
        </div>
      )}

      {items?.length === 0 && (
        <div className="card flex flex-col items-center gap-2 px-5 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-positive/15 text-positive">
            <InboxIcon className="size-6" aria-hidden="true" />
          </span>
          <p className="font-semibold">All caught up</p>
          <p className="text-[13px] text-muted">New payments that need a look will show up here.</p>
        </div>
      )}

      <ul className="flex flex-col gap-2.5">
        {items?.map((t) => {
          const guess = categories.find((c) => c.id === t.category_id)
          const reference = t.description && t.merchant && t.description.startsWith(`${t.merchant} — `) ? t.description.slice(t.merchant.length + 3) : ''
          const choices = categoriesFor(t.direction, categories)
            .filter((c) => c.id !== guess?.id)
            .sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) || a.name.localeCompare(b.name))
          const busy = saving === t.id
          return (
            <li key={t.id} className={`card flex flex-col gap-3 p-4 ${busy ? 'opacity-60' : ''}`}>
              <button onClick={() => onOpen(t)} className={`press flex items-start gap-3 rounded-[14px] text-left ${focusRing}`}>
                <CategoryBadge category={guess} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{t.merchant ?? t.description ?? 'Payment'}</span>
                  <span className="block text-[13px] text-muted">{dayLabel(t.date)}</span>
                  {reference && <span className="mt-0.5 block text-[13px] text-fg/85">“{reference}”</span>}
                </span>
                <span className={`money shrink-0 text-[15px] font-semibold ${t.direction === 'in' ? 'text-positive' : ''}`}>
                  {formatTransactionAmount(t.amount, t.direction)}
                </span>
              </button>

              {guess && (
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-[13px] text-muted">
                    Guess: <span className="font-semibold text-fg">{guess.name}</span>
                  </p>
                  <button
                    onClick={() => choose(t, guess.id)}
                    disabled={busy}
                    className={`press inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-positive/15 px-3 py-2 text-[13px] font-semibold text-positive ${focusRing}`}
                  >
                    <CheckIcon className="size-4" aria-hidden="true" /> Looks right
                  </button>
                </div>
              )}

              {/* One tap to sort: the categories I use most come first */}
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label={`Category for ${t.merchant ?? 'this payment'}`}>
                {choices.map((c) => {
                  const colour = categoryColour(c)
                  return (
                    <button
                      key={c.id}
                      onClick={() => choose(t, c.id)}
                      disabled={busy}
                      className={`press inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-raised py-1.5 pr-3 pl-2 text-[13px] font-medium ${focusRing}`}
                    >
                      <span style={{ color: colour }}>
                        <IconSvg name={iconFor(c)} className="size-4" />
                      </span>
                      {c.name}
                    </button>
                  )
                })}
                <button
                  onClick={() => onOpen(t)}
                  className={`press shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold text-accent ${focusRing}`}
                >
                  More…
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default Review
