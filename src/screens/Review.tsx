// "To review": payments the bank sync wasn't sure about (new shops, money to or
// from people). One tap on a category sorts it; "Looks right" keeps the guess;
// "More" opens the full detail (note, split, edit). Sorted payments teach the
// memory, so the same shop gets sorted by itself next time.
// Money in that looks like a payback (dad paying back a doctor's bill, a partner's
// half) gets "Looks like a payback for…" with one-tap linking, and past paybacks
// that were never linked are listed at the bottom.
import { useEffect, useState } from 'react'
import { CheckIcon, InboxIcon, LinkIcon } from '@heroicons/react/24/outline'
import CategoryBadge, { IconSvg } from '../components/CategoryBadge'
import ErrorText from '../components/ErrorText'
import PaybackSheet from '../components/PaybackSheet'
import ScreenHeader from '../components/ScreenHeader'
import { SkeletonRows } from '../components/Skeleton'
import { focusRing, haptic, secondaryButton } from '../components/ui'
import { markReviewed } from '../lib/bank'
import { categoriesFor, categoryColour } from '../lib/categories'
import { fetchCategoryUsage, fetchRange, fetchToReview } from '../lib/data'
import { savePaybackLinks, suggestPaybacks, unlinkedPaybacks, type Suggestion } from '../lib/paybacks'
import { dismissAlert, useDismissedAlerts } from '../lib/subscriptions'
import { dayLabel, formatMoney, formatTransactionAmount, toISODate } from '../lib/format'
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
  // For paybacks: recent money in, and the payments it could pay back
  const [recent, setRecent] = useState<Transaction[] | null>(null)
  const [linking, setLinking] = useState<Transaction | null>(null) // "Paid back for…" open
  const dismissed = useDismissedAlerts(version)
  const [now] = useState(() => Date.now())

  useEffect(() => {
    const since = new Date()
    since.setMonth(since.getMonth() - 4)
    const from = new Date()
    from.setDate(from.getDate() - PAST_PAYBACK_DAYS - 75)
    const until = new Date()
    until.setDate(until.getDate() + 1)
    Promise.all([fetchToReview(), fetchCategoryUsage(toISODate(since)), fetchRange(toISODate(from), toISODate(until))])
      .then(([list, used, rows]) => {
        setItems(list)
        setUsage(used)
        setRecent(rows)
      })
      .catch((e: Error) => setError(`Couldn’t load the list: ${e.message}. Check your connection and reload the page.`))
  }, [version])

  const payments = (recent ?? []).filter((t) => t.direction === 'out' && t.amount - t.paid_back > 0.004)
  const suggestionsFor = (t: Transaction): Suggestion[] => (t.direction === 'in' && recent ? suggestPaybacks(t, payments, categories) : [])

  // Past money in that looks like an unlinked payback (not the ones already in the list above)
  const pastFrom = toISODate(new Date(now - PAST_PAYBACK_DAYS * 86_400_000))
  const inList = new Set((items ?? []).map((t) => t.id))
  const past =
    recent && dismissed
      ? unlinkedPaybacks(
          recent.filter((t) => t.date >= pastFrom && !inList.has(t.id)),
          payments,
          categories,
          dismissed,
        )
      : []

  async function link(refund: Transaction, s: Suggestion) {
    setSaving(refund.id)
    setError('')
    const problem = await savePaybackLinks(
      refund.id,
      s.links.map((l) => ({ expenseId: l.expense.id, amount: l.amount })),
    )
    setSaving('')
    if (problem) return setError(problem)
    haptic()
    onChanged('Linked as a payback')
  }

  async function notAPayback(refund: Transaction) {
    const problem = await dismissAlert(`payback|${refund.id}`, dismissed ?? [])
    if (problem) return setError(problem)
    onChanged('Kept as money in')
  }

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

              {/* Money in: maybe it pays back something I paid */}
              {t.direction === 'in' && (
                <PaybackHint
                  suggestions={suggestionsFor(t)}
                  busy={busy}
                  onLink={(s) => link(t, s)}
                  onChoose={() => setLinking(t)}
                />
              )}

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

      {/* Past paybacks never linked (e.g. a partner's half, a shop refund) */}
      {past.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <div className="px-1">
            <h2 className="text-base font-semibold">Paybacks to link</h2>
            <p className="text-[13px] text-muted">
              Money that came back for something you paid. Linked, it counts against that payment instead of as income.
            </p>
          </div>
          <ul className="flex flex-col gap-2.5">
            {past.map(({ refund, suggestions }) => (
              <li key={refund.id} className={`card flex flex-col gap-3 p-4 ${saving === refund.id ? 'opacity-60' : ''}`}>
                <button onClick={() => onOpen(refund)} className={`press flex items-start gap-3 rounded-[14px] text-left ${focusRing}`}>
                  <CategoryBadge category={categories.find((c) => c.id === refund.category_id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{refund.merchant ?? refund.note ?? 'Money in'}</span>
                    <span className="block text-[13px] text-muted">{dayLabel(refund.date)}</span>
                  </span>
                  <span className="money shrink-0 text-[15px] font-semibold text-positive">
                    {formatTransactionAmount(refund.amount - refund.paying_back, 'in')}
                  </span>
                </button>
                <PaybackHint
                  suggestions={suggestions}
                  busy={saving === refund.id}
                  onLink={(s) => link(refund, s)}
                  onChoose={() => setLinking(refund)}
                  onNotPayback={() => notAPayback(refund)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      {linking && (
        <PaybackSheet
          key={linking.id}
          refund={linking}
          categories={categories}
          onDone={(message) => {
            setLinking(null)
            onChanged(message)
          }}
          onClose={() => setLinking(null)}
        />
      )}
    </div>
  )
}

const PAST_PAYBACK_DAYS = 90 // how far back to look for paybacks never linked

/**
 * "Looks like a payback for Doctor + Pharmacy" with one-tap Link, but only when exactly
 * one set of payments matches; with several, it asks me to choose (no wrong guesses).
 */
function PaybackHint({
  suggestions,
  busy,
  onLink,
  onChoose,
  onNotPayback,
}: {
  suggestions: Suggestion[]
  busy: boolean
  onLink: (s: Suggestion) => void
  onChoose: () => void
  onNotPayback?: () => void
}) {
  const suggestion = suggestions.length === 1 ? suggestions[0] : undefined
  return (
    <div className="flex flex-col gap-2 rounded-[14px] bg-accent/10 p-3">
      {suggestions.length > 1 ? (
        <p className="flex items-center gap-2 text-[13px]">
          <LinkIcon className="size-5 shrink-0 text-accent" aria-hidden="true" />
          This could pay back {suggestions.length} different sets of payments. Choose which.
        </p>
      ) : suggestion ? (
        <div className="flex items-center gap-2">
          <LinkIcon className="size-5 shrink-0 text-accent" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-[13px]">
            Looks like a payback for <span className="font-semibold">{suggestion.reason}</span>
            <span className="text-muted"> · {suggestion.links.map((l) => formatMoney(l.amount)).join(' + ')}</span>
          </p>
          <button onClick={() => onLink(suggestion)} disabled={busy} className={`${secondaryButton} px-3! py-1.5! text-[13px]`}>
            Link
          </button>
        </div>
      ) : (
        <p className="text-[13px] text-muted">Did someone pay you back for something?</p>
      )}
      <div className="flex gap-3">
        <button onClick={onChoose} className={`rounded text-[13px] font-semibold text-accent ${focusRing}`}>
          {suggestions.length > 1 ? 'Choose…' : suggestion ? 'Something else…' : 'Paid back for…'}
        </button>
        {onNotPayback && (
          <button onClick={onNotPayback} className={`rounded text-[13px] font-medium text-muted ${focusRing}`}>
            Not a payback
          </button>
        )}
      </div>
    </div>
  )
}

export default Review
