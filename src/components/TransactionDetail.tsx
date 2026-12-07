// A transaction's detail view: amount, category, date, where it came from, the bank's
// own text, split parts, and "More from this shop" (total, count, average, history).
// Edit opens the form; tapping a past visit opens that one instead.
import { useEffect, useState } from 'react'
import { fetchMerchantHistory } from '../lib/data'
import { fetchLinks } from '../lib/paybacks'
import { netAmount } from '../lib/splits'
import { formatMoney, formatTransactionAmount } from '../lib/format'
import { fromISODate } from '../lib/period'
import type { Category, Transaction } from '../lib/types'
import CategoryBadge from './CategoryBadge'
import { SkeletonRows } from './Skeleton'
import Sheet from './Sheet'
import { primaryButton, rowButton, secondaryButton } from './ui'

type Props = {
  transaction: Transaction
  categories: Category[]
  onEdit: (t: Transaction) => void
  onOpen: (t: Transaction) => void // open another transaction (from the shop history)
  onPayback: (t: Transaction) => void // money in: "Paid back for…"
  onClose: () => void
}

const longDate = (iso: string) =>
  fromISODate(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = (iso: string) => fromISODate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })

function TransactionDetail({ transaction: t, categories, onEdit, onOpen, onPayback, onClose }: Props) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const category = t.category_id ? byId.get(t.category_id) : undefined
  const isSplit = t.splits.length > 0
  const title = t.note || t.merchant || t.description || category?.name || 'Transaction'
  // Only show the bank's text and my note when they add something beyond the title
  const showDescription = !!t.description && t.description !== title && t.description !== t.merchant
  const showNote = !!t.note && t.note !== title

  // "More from this shop": everything with the same merchant, all time
  const [history, setHistory] = useState<Transaction[] | null>(null)
  useEffect(() => {
    if (!t.merchant) return
    let cancelled = false
    fetchMerchantHistory(t.merchant)
      .then((rows) => !cancelled && setHistory(rows))
      .catch(() => !cancelled && setHistory([]))
    return () => {
      cancelled = true
    }
  }, [t.merchant])

  // Paybacks linked to this one (the payments it pays back, or who paid it back)
  const [links, setLinks] = useState<{ other: Transaction; amount: number }[] | null>(null)
  const hasLinks = (t.direction === 'out' ? t.paid_back : t.paying_back) > 0
  useEffect(() => {
    if (!hasLinks) return
    let cancelled = false
    fetchLinks(t)
      .then((list) => !cancelled && setLinks(list))
      .catch(() => !cancelled && setLinks([]))
    return () => {
      cancelled = true
    }
  }, [t, hasLinks])

  const spentThere = (history ?? []).filter((h) => h.direction === 'out')
  const totalCents = spentThere.reduce((sum, h) => sum + Math.round(h.amount * 100), 0)
  const others = (history ?? []).filter((h) => h.id !== t.id).slice(0, 5)

  return (
    <Sheet title="Transaction" onClose={onClose}>
      <div className="flex flex-col gap-4">
        {/* The essentials */}
        <div className="flex flex-col items-center gap-2 pt-1 text-center">
          <CategoryBadge category={isSplit ? (byId.get(t.splits[0].category_id ?? '') ?? undefined) : category} size={56} />
          <p className="mt-1 max-w-full truncate text-lg font-semibold">{title}</p>
          <p className={`text-4xl font-bold tracking-tight ${t.direction === 'in' ? 'text-positive' : ''}`}>
            {formatTransactionAmount(t.amount, t.direction)}
          </p>
          <p className="text-sm text-muted">{longDate(t.date)}</p>
          <span className="rounded-full bg-raised px-3 py-1 text-xs font-medium text-muted">
            {t.source === 'manual' ? 'Added by hand' : 'Imported from N26'}
          </span>
        </div>

        {/* Category, or the split parts */}
        <section className="card p-4">
          {isSplit ? (
            <>
              <h3 className="mb-1 text-xs font-medium text-muted">Split into {t.splits.length} parts</h3>
              <ul className="divide-y divide-line">
                {t.splits.map((s) => {
                  const c = s.category_id ? byId.get(s.category_id) : undefined
                  return (
                    <li key={s.id} className="flex items-center gap-3 py-2.5">
                      <CategoryBadge category={c} size={34} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{s.note || c?.name || 'Uncategorized'}</span>
                        {s.note && <span className="block text-xs text-muted">{c?.name ?? 'Uncategorized'}</span>}
                      </span>
                      <span className="money text-sm font-semibold">{formatMoney(s.amount)}</span>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <CategoryBadge category={category} size={34} />
              <div>
                <p className="text-xs text-muted">Category</p>
                <p className="text-sm font-medium">{category?.name ?? 'Uncategorized'}</p>
              </div>
            </div>
          )}
        </section>

        {/* Paybacks */}
        {hasLinks && (
          <section className="card flex flex-col gap-2 p-4">
            <h3 className="text-sm font-semibold text-positive">
              {t.direction === 'out'
                ? `${formatMoney(t.paid_back)} paid back · you paid ${formatMoney(netAmount(t))}`
                : `Pays back ${formatMoney(t.paying_back)}${netAmount(t) > 0 ? ` · ${formatMoney(netAmount(t))} counts as money in` : ''}`}
            </h3>
            {links === null ? (
              <SkeletonRows count={1} />
            ) : (
              <ul className="-mb-1 divide-y divide-line">
                {links.map((l) => (
                  <li key={l.other.id}>
                    <button onClick={() => onOpen(l.other)} className={rowButton}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{l.other.note || l.other.merchant || 'Transaction'}</span>
                        <span className="block text-xs text-muted">{shortDate(l.other.date)}</span>
                      </span>
                      <span className="money text-sm font-semibold">{formatMoney(l.amount)}</span>
                      <span className="text-muted" aria-hidden="true">
                        ›
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* What the bank wrote, and my note */}
        {(showDescription || showNote) && (
          <section className="card flex flex-col gap-3 p-4 text-sm">
            {showDescription && (
              <div>
                <p className="text-xs text-muted">Bank description</p>
                <p className="mt-0.5 break-words">{t.description}</p>
              </div>
            )}
            {showNote && (
              <div>
                <p className="text-xs text-muted">Note</p>
                <p className="mt-0.5">{t.note}</p>
              </div>
            )}
          </section>
        )}

        {/* More from this shop */}
        {t.merchant && (
          <section className="card flex flex-col gap-3 p-4">
            <h3 className="text-sm font-semibold">More from {t.merchant}</h3>
            {history === null ? (
              <SkeletonRows count={2} />
            ) : (
              <>
                <dl className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-raised px-2 py-2.5">
                    <dt className="text-[11px] text-muted">Spent there</dt>
                    <dd className="text-sm font-semibold">{formatMoney(totalCents / 100)}</dd>
                  </div>
                  <div className="rounded-xl bg-raised px-2 py-2.5">
                    <dt className="text-[11px] text-muted">Times</dt>
                    <dd className="text-sm font-semibold">{spentThere.length}</dd>
                  </div>
                  <div className="rounded-xl bg-raised px-2 py-2.5">
                    <dt className="text-[11px] text-muted">Average</dt>
                    <dd className="text-sm font-semibold">
                      {spentThere.length ? formatMoney(totalCents / 100 / spentThere.length) : '–'}
                    </dd>
                  </div>
                </dl>
                {others.length > 0 && (
                  <ul className="-mb-1 divide-y divide-line">
                    {others.map((h) => (
                      <li key={h.id}>
                        <button onClick={() => onOpen(h)} className={rowButton}>
                          <span className="flex-1 text-sm text-muted">{shortDate(h.date)}</span>
                          <span className={`money text-sm font-semibold ${h.direction === 'in' ? 'text-positive' : ''}`}>
                            {formatTransactionAmount(h.amount, h.direction)}
                          </span>
                          <span className="text-muted" aria-hidden="true">
                            ›
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        )}

        {t.direction === 'in' && (
          <button onClick={() => onPayback(t)} className={secondaryButton}>
            {t.paying_back > 0 ? 'Change what it pays back' : 'Paid back for…'}
          </button>
        )}
        <button onClick={() => onEdit(t)} className={primaryButton}>
          Edit
        </button>
      </div>
    </Sheet>
  )
}

export default TransactionDetail
