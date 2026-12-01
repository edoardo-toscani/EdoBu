// Menu -> Notifications: turn phone notifications on for this device, choose which
// kinds, and send a test. EdoBu checks at most 3 times a day and sends at most one
// notification each time, only when something's new.
import { useEffect, useState } from 'react'
import { BellAlertIcon, BellSlashIcon } from '@heroicons/react/24/outline'
import ErrorText from '../components/ErrorText'
import ScreenHeader from '../components/ScreenHeader'
import { SkeletonRows } from '../components/Skeleton'
import { focusRing, haptic, primaryButton, secondaryButton } from '../components/ui'
import {
  countDevices,
  fetchNotifyPrefs,
  pushState,
  saveNotifyPrefs,
  sendTestPush,
  turnOffPush,
  turnOnPush,
  type NotifyPrefs,
  type PushState,
} from '../lib/push'

const KINDS: { key: keyof NotifyPrefs; title: string; hint: string }[] = [
  { key: 'payments', title: 'New payments', hint: '“3 new payments, 1 to review”, only when something arrived' },
  { key: 'budgets', title: 'Budget warnings', hint: 'Once at 90%, once when it goes over, per budget per month' },
  { key: 'bank', title: 'Bank access ending', hint: '14, 3 and 1 day before N26’s permission ends' },
  { key: 'review', title: 'Month in review', hint: 'On the 1st, when last month’s recap is ready' },
]

function Notifications({ onChanged }: { onChanged: (message: string) => void }) {
  const [state, setState] = useState<PushState | null>(null)
  const [prefs, setPrefs] = useState<NotifyPrefs | null>(null)
  const [devices, setDevices] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tested, setTested] = useState(false)

  async function refresh() {
    const [s, p, d] = await Promise.all([pushState(), fetchNotifyPrefs(), countDevices()])
    setState(s)
    setPrefs(p)
    setDevices(d)
  }

  useEffect(() => {
    Promise.all([pushState(), fetchNotifyPrefs(), countDevices()])
      .then(([s, p, d]) => {
        setState(s)
        setPrefs(p)
        setDevices(d)
      })
      .catch((e: Error) => setError(`Couldn’t load your settings: ${e.message}`))
  }, [])

  async function toggleDevice() {
    setBusy(true)
    setError('')
    const problem = state === 'on' ? await turnOffPush() : await turnOnPush()
    if (problem) setError(problem)
    else {
      haptic()
      onChanged(state === 'on' ? 'Notifications off on this device' : 'Notifications on')
    }
    await refresh().catch(() => {})
    setBusy(false)
  }

  async function toggleKind(key: keyof NotifyPrefs) {
    if (!prefs) return
    const next = { ...prefs, [key]: !prefs[key] }
    setPrefs(next)
    const problem = await saveNotifyPrefs(next)
    if (problem) {
      setError(problem)
      setPrefs(prefs)
    }
  }

  async function test() {
    setBusy(true)
    setError('')
    setTested(false)
    const problem = await sendTestPush()
    if (problem) setError(problem)
    else setTested(true)
    setBusy(false)
  }

  const on = state === 'on'

  return (
    <div className="flex flex-col gap-[14px]">
      <ScreenHeader title="Notifications" />

      {!state && !error && (
        <div className="card p-[18px]">
          <SkeletonRows count={3} />
        </div>
      )}
      {!state && error && <ErrorText>{error}</ErrorText>}

      {state && (
        <section className="card flex flex-col gap-4 p-[18px]">
          <div className="flex items-center gap-3">
            <span className={`grid size-11 place-items-center rounded-xl ${on ? 'bg-positive/15 text-positive' : 'bg-accent/15 text-accent'}`}>
              {on ? <BellAlertIcon className="size-6" aria-hidden="true" /> : <BellSlashIcon className="size-6" aria-hidden="true" />}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px] font-semibold">{on ? 'On for this device' : 'Off on this device'}</h2>
              <p className="text-[13px] text-muted">
                {devices === 0 ? 'No devices yet' : `${devices} ${devices === 1 ? 'device' : 'devices'} with notifications on`}
              </p>
            </div>
          </div>

          {state === 'unsupported' && <p className="text-[14px] text-muted">This browser can’t show notifications. Use Chrome on your phone, with EdoBu installed.</p>}
          {state === 'needs-install' && (
            <p className="text-[14px] text-muted">Open EdoBu from its icon on your phone (or edo-bu.vercel.app) to turn notifications on.</p>
          )}
          {state === 'blocked' && (
            <p className="text-[14px] text-muted">
              Notifications are blocked for EdoBu. On Android: long-press the EdoBu icon → App info → Notifications → allow. Then come back here.
            </p>
          )}

          {(state === 'off' || state === 'on') && (
            <button onClick={toggleDevice} disabled={busy} className={on ? secondaryButton : primaryButton}>
              {busy ? 'One moment…' : on ? 'Turn off on this device' : 'Turn on notifications'}
            </button>
          )}
          {on && (
            <button onClick={test} disabled={busy} className={`self-start rounded text-[14px] font-medium text-accent ${focusRing}`}>
              Send a test notification
            </button>
          )}
          {tested && <p className="text-[14px] text-positive">Sent. It should appear in a few seconds.</p>}
          {error && <ErrorText>{error}</ErrorText>}
        </section>
      )}

      {prefs && (
        <section className="card px-4 py-1.5">
          <h2 className="px-0 pt-2.5 pb-1 text-base font-semibold">What to tell me</h2>
          <ul className="divide-y divide-line">
            {KINDS.map((k) => (
              <li key={k.key} className="flex items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span id={`kind-${k.key}`} className="block text-[15px] font-medium">
                    {k.title}
                  </span>
                  <span className="block text-[12px] text-muted">{k.hint}</span>
                </span>
                <button
                  role="switch"
                  aria-checked={prefs[k.key]}
                  aria-labelledby={`kind-${k.key}`}
                  onClick={() => toggleKind(k.key)}
                  className={`relative h-7 w-12 shrink-0 rounded-full bg-raised transition-colors aria-checked:bg-accent ${focusRing}`}
                >
                  <span aria-hidden="true" className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-fg shadow transition-transform ${prefs[k.key] ? 'translate-x-5' : ''}`} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="px-1 text-[13px] text-muted">
        EdoBu checks N26 around 8:00, 13:00 and 20:00 and sends at most one notification each time, combining everything new. Nothing new,
        nothing sent.
      </p>
    </div>
  )
}

export default Notifications
