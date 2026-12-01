// Small notes on Home about the bank sync: "4 payments to review" and, near the
// end of N26's permission, "Renew access". Shows nothing when all is well.
import { useEffect, useState } from 'react'
import { ChevronRightIcon, ExclamationTriangleIcon, InboxIcon } from '@heroicons/react/24/outline'
import { countToReview, daysLeft, fetchConnection } from '../lib/bank'
import { rowButton } from './ui'

const RENEW_WHEN_DAYS = 14

function BankBanner({ version }: { version: number }) {
  const [toReview, setToReview] = useState(0)
  const [renewIn, setRenewIn] = useState<number | null>(null) // days, when it's time to renew
  const [ended, setEnded] = useState(false)

  useEffect(() => {
    countToReview()
      .then(setToReview)
      .catch(() => setToReview(0)) // a nice-to-have on Home
    fetchConnection()
      .then((c) => {
        const left = c ? daysLeft(c) : null
        setEnded(c?.status === 'expired' || left === 0)
        setRenewIn(c?.status === 'active' && left !== null && left > 0 && left <= RENEW_WHEN_DAYS ? left : null)
      })
      .catch(() => {})
  }, [version])

  if (!toReview && renewIn === null && !ended) return null
  const amber = 'var(--color-cat-4)'

  return (
    <div className="flex flex-col gap-2.5">
      {toReview > 0 && (
        <a href="#/review" className="card block px-4 py-1">
          <span className={rowButton}>
            <span className="grid size-10 place-items-center rounded-xl bg-accent/15 text-accent">
              <InboxIcon className="size-5" aria-hidden="true" />
            </span>
            <span className="flex-1">
              <span className="block text-[15px] font-semibold">
                {toReview} {toReview === 1 ? 'payment' : 'payments'} to review
              </span>
              <span className="block text-[13px] text-muted">New from N26. One tap each to sort.</span>
            </span>
            <ChevronRightIcon className="size-4 text-muted" aria-hidden="true" />
          </span>
        </a>
      )}
      {(renewIn !== null || ended) && (
        <a href="#/bank" className="card block px-4 py-1">
          <span className={rowButton}>
            <span
              className="grid size-10 place-items-center rounded-xl"
              style={{ color: amber, background: `color-mix(in srgb, ${amber} 16%, transparent)` }}
            >
              <ExclamationTriangleIcon className="size-5" aria-hidden="true" />
            </span>
            <span className="flex-1">
              <span className="block text-[15px] font-semibold">
                {ended ? 'N26 sync stopped' : `N26 access ends in ${renewIn} ${renewIn === 1 ? 'day' : 'days'}`}
              </span>
              <span className="block text-[13px] text-muted">{ended ? 'Reconnect to keep syncing.' : 'Renew it in a few taps.'}</span>
            </span>
            <ChevronRightIcon className="size-4 text-muted" aria-hidden="true" />
          </span>
        </a>
      )}
    </div>
  )
}

export default BankBanner
