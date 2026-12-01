// Menu -> Bank connection: connect N26 (read-only), see when it last synced and
// when the permission ends, sync by hand, renew, or disconnect.
import { useEffect, useState } from 'react'
import { ArrowPathIcon, BuildingLibraryIcon, CheckCircleIcon, ShieldCheckIcon } from '@heroicons/react/24/outline'
import ConfirmDelete from '../components/ConfirmDelete'
import ErrorText from '../components/ErrorText'
import ScreenHeader from '../components/ScreenHeader'
import { SkeletonRows } from '../components/Skeleton'
import { primaryButton, secondaryButton } from '../components/ui'
import { daysLeft, describe, disconnectBank, fetchConnection, startConnect, syncOnce, syncProblem, type BankConnection, type SyncResult } from '../lib/bank'
import { formatMoney } from '../lib/format'
import type { Category } from '../lib/types'

export type BankNotice = { tone: 'info' | 'good' | 'error'; text: string } | null

type Props = {
  categories: Category[]
  version: number
  notice: BankNotice // e.g. "Connected!" after coming back from N26
  onSynced: (result: SyncResult) => void
  onChanged: () => void
}

const RENEW_WHEN_DAYS = 14 // suggest renewing this close to the end

function Bank({ categories, version, notice, onSynced, onChanged }: Props) {
  const [connection, setConnection] = useState<BankConnection | null | undefined>(undefined) // undefined = loading
  const [busy, setBusy] = useState<'' | 'connect' | 'sync' | 'disconnect'>('')
  const [error, setError] = useState('')
  const [result, setResult] = useState('')
  const [unconfirmed, setUnconfirmed] = useState(false) // Disconnect wasn't confirmed by Enable Banking

  useEffect(() => {
    fetchConnection()
      .then(setConnection)
      .catch((e: Error) => setError(`Couldn’t load the connection: ${e.message}`))
  }, [version])

  async function connect() {
    setBusy('connect')
    setError('')
    try {
      await startConnect() // leaves the app for N26
    } catch (e) {
      setError((e as Error).message)
      setBusy('')
    }
  }

  async function sync() {
    setBusy('sync')
    setError('')
    setResult('')
    try {
      const outcome = await syncOnce(categories)
      setResult(describe(outcome))
      onSynced(outcome)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy('')
  }

  async function disconnect() {
    setBusy('disconnect')
    setError('')
    try {
      const { confirmed } = await disconnectBank()
      setResult('')
      setUnconfirmed(!confirmed)
      onChanged()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy('')
  }

  const left = connection ? daysLeft(connection) : null
  const active = connection?.status === 'active' && left !== 0

  return (
    <div className="flex flex-col gap-[14px]">
      <ScreenHeader title="Bank connection" />

      {notice && (notice.tone === 'error' ? <ErrorText>{notice.text}</ErrorText> : <Notice text={notice.text} good={notice.tone === 'good'} />)}

      {connection === undefined && !error && (
        <div className="card p-[18px]">
          <SkeletonRows count={3} />
        </div>
      )}

      {unconfirmed && (
        <ErrorText>
          Disconnected in EdoBu, but Enable Banking didn’t confirm it. To be sure, also withdraw EdoBu’s access in the N26 app (in its
          settings, under connected apps or third-party access).
        </ErrorText>
      )}

      {/* Not connected (or the permission ended) */}
      {connection !== undefined && !active && (
        <section className="card flex flex-col gap-4 p-[18px]">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-accent/15 text-accent">
              <BuildingLibraryIcon className="size-6" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-[17px] font-semibold">{connection ? 'Reconnect N26' : 'Connect N26'}</h2>
              <p className="text-[13px] text-muted">
                {connection ? 'N26’s permission has ended, so syncing stopped.' : 'New payments arrive on their own.'}
              </p>
            </div>
          </div>
          <ul className="flex flex-col gap-2 text-[14px] text-muted">
            <Point>You log in on N26’s own site and approve in the N26 app. EdoBu never sees your N26 password.</Point>
            <Point>Read-only: EdoBu can see payments and your balance. It can’t move money.</Point>
            <Point>The permission lasts up to 180 days, then you renew it with a few taps.</Point>
          </ul>
          <button onClick={connect} disabled={busy !== ''} className={primaryButton}>
            {busy === 'connect' ? 'Opening N26…' : connection ? 'Reconnect N26' : 'Connect N26'}
          </button>
        </section>
      )}

      {/* Connected */}
      {connection && active && (
        <section className="card flex flex-col gap-4 p-[18px]">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-positive/15 text-positive">
              <BuildingLibraryIcon className="size-6" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px] font-semibold">N26</h2>
              <p className="flex items-center gap-1 text-[13px] text-positive">
                <CheckCircleIcon className="size-4" aria-hidden="true" /> Connected, read-only
              </p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-2.5">
            <Fact label="Balance" value={connection.balance === null ? '—' : formatMoney(connection.balance)} />
            <Fact label="Last synced" value={connection.last_synced_at ? when(connection.last_synced_at) : 'Not yet'} />
            <Fact
              label="Access until"
              value={connection.valid_until ? new Date(connection.valid_until).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}
            />
            <Fact label="Days left" value={left === null ? '—' : String(left)} warn={left !== null && left <= RENEW_WHEN_DAYS} />
          </dl>

          {syncProblem(connection) && (
            <div className="flex flex-col gap-1 rounded-[14px] bg-[color-mix(in_srgb,var(--color-cat-4)_14%,transparent)] p-3 text-[14px]">
              <p className="font-semibold">
                <span aria-hidden="true">⚠ </span>The last sync didn’t work
                {connection.last_error_at && ` (${when(connection.last_error_at)})`}
              </p>
              <p className="text-muted">{syncProblem(connection)}</p>
              <p className="text-muted">EdoBu tries again by itself. If it keeps failing, try Sync now, or reconnect.</p>
            </div>
          )}

          <p className="text-[13px] text-muted">EdoBu syncs when you open it and about 3 times a day on its own.</p>

          <button onClick={sync} disabled={busy !== ''} className={primaryButton}>
            <span className="inline-flex items-center gap-2">
              <ArrowPathIcon className={`size-5 ${busy === 'sync' ? 'motion-safe:animate-spin' : ''}`} aria-hidden="true" />
              {busy === 'sync' ? 'Syncing…' : 'Sync now'}
            </span>
          </button>
          <div aria-live="polite">
            {result && (
              <p className="text-[14px]">
                {result}
                {result.includes('to review') && (
                  <>
                    {' '}
                    <a href="#/review" className="font-semibold text-accent underline underline-offset-2">
                      Review them
                    </a>
                  </>
                )}
              </p>
            )}
          </div>

          {left !== null && left <= RENEW_WHEN_DAYS && (
            <div className="flex flex-col gap-2 rounded-[14px] bg-[color-mix(in_srgb,var(--color-cat-4)_14%,transparent)] p-3">
              <p className="text-[14px]">N26’s permission ends in {left} {left === 1 ? 'day' : 'days'}. Renew it to keep syncing.</p>
              <button onClick={connect} disabled={busy !== ''} className={secondaryButton}>
                {busy === 'connect' ? 'Opening N26…' : 'Renew access'}
              </button>
            </div>
          )}

          <ConfirmDelete
            label="Disconnect N26"
            question="Stop syncing with N26? EdoBu keeps the payments it already has, and N26 stops sharing. You can connect again any time."
            busy={busy === 'disconnect'}
            confirmLabel="Disconnect"
            busyLabel="Disconnecting…"
            onConfirm={disconnect}
          />
        </section>
      )}

      {error && <ErrorText>{error}</ErrorText>}

      <section className="flex items-start gap-3 px-1 text-[13px] text-muted">
        <ShieldCheckIcon className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <p>
          Bank data comes through Enable Banking, a licensed EU provider supervised by the Finnish financial authority. The key
          that signs requests stays on EdoBu’s server, never on this device. You can also withdraw access in the N26 app.
        </p>
      </section>
    </div>
  )
}

function when(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === today.toDateString()) return `Today ${time}`
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${time}`
}

function Point({ children }: { children: string }) {
  return (
    <li className="flex items-start gap-2">
      <CheckCircleIcon className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden="true" />
      <span>{children}</span>
    </li>
  )
}

function Fact({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-[14px] bg-raised px-3 py-2.5">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className={`text-[15px] font-semibold ${warn ? 'text-[var(--color-cat-4)]' : ''}`}>{value}</dd>
    </div>
  )
}

function Notice({ text, good }: { text: string; good: boolean }) {
  return (
    <p role="status" className={`flex items-start gap-2 rounded-[14px] px-3.5 py-3 text-[14px] ${good ? 'bg-positive/12 text-positive' : 'bg-accent/10 text-accent'}`}>
      {good && <CheckCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
      <span>{text}</span>
    </p>
  )
}

export default Bank
