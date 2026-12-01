// Shown instead of the app while it's locked. Asks for the fingerprint straight away;
// if that's cancelled, a button tries again. Logging out is the way out if the
// fingerprint keeps failing (then I log back in with my password).
import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { focusRing, primaryButton } from './ui'

function LockScreen({ onUnlock }: { onUnlock: () => Promise<boolean> }) {
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const asked = useRef(false)

  async function tryUnlock() {
    setBusy(true)
    const ok = await onUnlock()
    setBusy(false)
    if (!ok) setFailed(true)
  }

  // Ask once automatically when the lock screen appears
  useEffect(() => {
    if (asked.current) return
    asked.current = true
    void tryUnlock()
    // Runs once when the screen appears, on purpose.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col items-center justify-center gap-6 px-4 text-center">
      <img src="/icons/icon-192.png" alt="" className="size-20 rounded-2xl shadow-lg" />
      <div>
        <h1 className="text-2xl font-semibold">EdoBu is locked</h1>
        <p className="mt-1 text-pencil">Use your fingerprint or your phone's PIN to open it.</p>
      </div>
      {failed && <p className="text-pencil">Not unlocked. Tap Unlock to try again.</p>}
      <button onClick={tryUnlock} disabled={busy} className={primaryButton}>
        {busy ? 'Waiting for fingerprint…' : 'Unlock'}
      </button>
      <button
        onClick={() => supabase.auth.signOut()}
        className={`rounded px-2 py-1 text-sm text-pencil underline underline-offset-4 ${focusRing}`}
      >
        Log out instead
      </button>
    </main>
  )
}

export default LockScreen
