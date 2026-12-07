// "Paid back for…": link money that came in to the payment(s) it pays back.
// Shows the best matches first (one tap), and below them every recent payment to
// tick by hand. Whatever isn't covered by the ticked payments stays money in.
import { useEffect, useState } from 'react'
import { CheckIcon, LinkIcon } from '@heroicons/react/24/outline'
import { dayLabel, formatMoney } from '../lib/format'
import { fetchCandidates, fetchLinks, savePaybackLinks, suggestPaybacks, type Suggestion } from '../lib/paybacks'
import type { Category, Transaction } from '../lib/types'
import CategoryBadge from './CategoryBadge'
import ErrorText from './ErrorText'
import Sheet from './Sheet'
import { SkeletonRows } from './Skeleton'
import { focusRing, haptic, primaryButton, secondaryButton } from './ui'

type Props = {
  refund: Transaction // money in
  categories: Category[]
  onDone: (message: string) => void
  onClose: () => void
}

const cents = (n: number) => Math.round(n * 100)

/** Covers the ticked payments in order until the payback (in cents) is used up. */
function allocate(ids: string[], payments: Transaction[], total: number, left: (t: Transaction) => number) {
  const result: { expenseId: string; amount: number }[] = []
  let remaining = total
  for (const id of ids) {
    const t = payments.find((p) => p.id === id)
    if (!t || remaining <= 0) continue
    const take = Math.min(left(t), remaining)
    remaining -= take
    result.push({ expenseId: id, amount: take / 100 })
  }
  return result
}

function PaybackSheet({ refund, categories, onDone, onClose }: Props) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const [candidates, setCandidates] = useState<Transaction[] | null>(null)
  const [existing, setExisting] = useState<{ other: Transaction; amount: number }[]>([])
  const [picked, setPicked] = useState<string[]>([]) // payment ids, in the order ticked
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([fetchCandidates(refund.date), fetchLinks(refund)])
      .then(([list, links]) => {
        // Payments already linked to THIS payback are free again while choosing
        const freed = new Map(links.map((l) => [l.other.id, l.amount]))
        setCandidates(
          list
            .map((t) => (freed.has(t.id) ? { ...t, paid_back: t.paid_back - freed.get(t.id)! } : t))
            // From the payback's date backwards (the payments just before it first), later ones last
            .sort((a, b) => {
              const after = (t: Transaction) => (t.date > refund.date ? 1 : 0)
              return after(a) - after(b) || b.date.localeCompare(a.date)
            }),
        )
        setExisting(links)
        setPicked(links.map((l) => l.other.id))
      })
      .catch((e: Error) => setError(`Couldn’t load your payments: ${e.message}`))
  }, [refund])

  const total = cents(refund.amount)
  const left = (t: Transaction) => cents(t.amount) - cents(t.paid_back)
  const suggestions: Suggestion[] = candidates
    ? suggestPaybacks({ ...refund, paying_back: 0 }, candidates, categories)
    : []

  // Ticked payments, covered in the order ticked, never more than the payback
  const allocation = allocate(picked, candidates ?? [], total, left)
  const linkedCents = allocation.reduce((sum, a) => sum + cents(a.amount), 0)

  async function save(links: { expenseId: string; amount: number }[], message: string) {
    setBusy(true)
    setError('')
    const problem = await savePaybackLinks(refund.id, links)
    setBusy(false)
    if (problem) return setError(problem)
    haptic()
    onDone(message)
  }

  const who = refund.merchant ?? refund.note ?? 'Money in'

  return (
    <Sheet title="Paid back for…" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="hero-card flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-white/75">
              {who} · {dayLabel(refund.date)}
            </p>
            <p className="text-[13px] text-white/75">Which payments does this pay back?</p>
          </div>
          <p className="shrink-0 text-2xl font-bold tracking-tight">{formatMoney(refund.amount, '+')}</p>
        </div>

        {!candidates && !error && <SkeletonRows count={4} />}

        {/* Best matches: one tap */}
        {suggestions.length > 0 && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">Looks like</h3>
            {suggestions.map((s, i) => (
              <div key={i} className="flex items-center gap-3 rounded-[16px] border border-accent/30 bg-accent/10 p-3">
                <LinkIcon className="size-5 shrink-0 text-accent" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{s.reason}</span>
                  <span className="block text-[12px] text-muted">
                    {s.links.map((l) => `${dayLabel(l.expense.date)} ${formatMoney(l.amount)}`).join(' · ')}
                  </span>
                </span>
                <button
                  onClick={() => save(s.links.map((l) => ({ expenseId: l.expense.id, amount: l.amount })), 'Linked as a payback')}
                  disabled={busy}
                  className={`${secondaryButton} px-3! py-2!`}
                >
                  Link
                </button>
              </div>
            ))}
          </section>
        )}

        {/* Or tick them by hand */}
        {candidates && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold">{suggestions.length ? 'Or pick the payments' : 'Pick the payments'}</h3>
            {candidates.length === 0 && <p className="text-[13px] text-muted">No payments in the 2½ months before this one.</p>}
            <ul className="divide-y divide-line rounded-[16px] bg-raised/50 px-3">
              {candidates.map((t) => {
                const on = picked.includes(t.id)
                const category = t.category_id ? byId.get(t.category_id) : undefined
                const partlyBack = cents(t.paid_back) > 0
                return (
                  <li key={t.id}>
                    <button
                      role="checkbox"
                      aria-checked={on}
                      onClick={() => setPicked(on ? picked.filter((p) => p !== t.id) : [...picked, t.id])}
                      className={`press flex w-full items-center gap-3 py-2.5 text-left ${focusRing}`}
                    >
                      <span
                        className={`grid size-6 shrink-0 place-items-center rounded-lg border ${on ? 'border-accent bg-accent text-canvas' : 'border-line'}`}
                        aria-hidden="true"
                      >
                        {on && <CheckIcon className="size-4" />}
                      </span>
                      <CategoryBadge category={category} size={32} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium">{t.note || t.merchant || category?.name || 'Payment'}</span>
                        <span className="block text-[12px] text-muted">
                          {dayLabel(t.date)}
                          {partlyBack ? ` · ${formatMoney(t.paid_back)} already paid back` : ''}
                        </span>
                      </span>
                      <span className="money shrink-0 text-[14px] font-semibold">{formatMoney(left(t) / 100)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {/* Always visible at the bottom: what's ticked so far, and the button to save it */}
        {candidates && (
          <div className="sticky bottom-[calc(-1.5rem-env(safe-area-inset-bottom))] -mx-[18px] -mb-[calc(1.5rem+env(safe-area-inset-bottom))] flex flex-col gap-2 border-t border-line bg-[#0e1528]/95 px-[18px] pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur">
            {error && <ErrorText>{error}</ErrorText>}
            <p className="text-[13px] text-muted" aria-live="polite">
              {picked.length === 0 ? (
                'Tick the payments this money covers.'
              ) : linkedCents < total ? (
                <>
                  <span className="font-semibold text-fg">
                    {formatMoney(linkedCents / 100)} of {formatMoney(total / 100)}
                  </span>{' '}
                  linked · the other {formatMoney((total - linkedCents) / 100)} stays money in
                </>
              ) : (
                <span className="font-semibold text-positive">All {formatMoney(total / 100)} linked ✓</span>
              )}
            </p>
            <button
              onClick={() => save(allocation, allocation.length ? 'Linked as a payback' : 'Unlinked')}
              disabled={busy || (picked.length === 0 && existing.length === 0)}
              className={primaryButton}
            >
              {busy
                ? 'Saving…'
                : picked.length === 0
                  ? existing.length
                    ? 'Unlink'
                    : 'Pick the payments it covers'
                  : `Link ${allocation.length} ${allocation.length === 1 ? 'payment' : 'payments'}`}
            </button>
          </div>
        )}
        {!candidates && error && <ErrorText>{error}</ErrorText>}
      </div>
    </Sheet>
  )
}

export default PaybackSheet
