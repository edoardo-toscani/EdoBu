// Settings: categories, groups, rules, the fingerprint lock, and my account.
import { useEffect, useState } from 'react'
import ErrorText from '../components/ErrorText'
import { focusRing, secondaryButton } from '../components/ui'
import { disableLock, enableLock, lockEnabled, lockSupported } from '../lib/appLock'
import { supabase } from '../lib/supabase'

function Settings({ email }: { email: string }) {
  const [supported, setSupported] = useState<boolean | null>(null) // null = still checking
  const [lockOn, setLockOn] = useState(lockEnabled)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    lockSupported().then(setSupported)
  }, [])

  async function toggleLock() {
    setError('')
    if (lockOn) {
      disableLock()
      setLockOn(false)
      return
    }
    setBusy(true)
    try {
      await enableLock(email) // the phone asks for the fingerprint/PIN once
      setLockOn(true)
    } catch {
      setError("The lock wasn't turned on: the fingerprint check was cancelled or failed. Try again.")
    }
    setBusy(false)
  }

  const link = (href: string, title: string, hint: string) => (
    <li>
      <a href={href} className={`flex items-center gap-3 rounded-md py-3 ${focusRing}`}>
        <span className="flex-1">
          <span className="block font-semibold">{title}</span>
          <span className="block text-[13px] text-pencil">{hint}</span>
        </span>
        <span className="text-pencil" aria-hidden="true">
          ›
        </span>
      </a>
    </li>
  )

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <ul className="border-b border-grid pb-3">
        {link('#/categories', 'Categories', 'Create, rename, recolour or delete')}
        {link('#/groups', 'Groups', 'Add up related categories, like Food out')}
        {link('#/rules', 'Rules', 'Sort imported transactions automatically')}
      </ul>

      <section className="flex flex-col gap-3 border-b border-grid pb-6">
        <h2 className="text-lg font-semibold">Security</h2>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold" id="lock-label">
              Lock with fingerprint
            </p>
            <p className="text-[13px] text-pencil">
              {supported === false
                ? "This device or browser can't use a fingerprint or screen lock."
                : 'Asks for your fingerprint or phone PIN when you open EdoBu, and after a minute away. Set per device.'}
            </p>
          </div>
          <button
            role="switch"
            aria-checked={lockOn}
            aria-labelledby="lock-label"
            onClick={toggleLock}
            disabled={busy || !supported}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors aria-checked:bg-ink bg-grid disabled:opacity-50 ${focusRing}`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-paper shadow transition-transform ${lockOn ? 'translate-x-5' : ''}`}
            />
          </button>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Account</h2>
        <p>
          Logged in as <span className="font-semibold">{email}</span>
        </p>
        <button onClick={() => supabase.auth.signOut()} className={`self-start ${secondaryButton}`}>
          Log out
        </button>
      </section>
    </div>
  )
}

export default Settings
