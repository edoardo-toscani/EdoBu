// Shown instead of the app while it's locked (Midnight style). Asks for the
// fingerprint straight away; if that's cancelled, the big fingerprint button tries
// again. Logging out is the way out if the fingerprint keeps failing (then I log
// back in with my password).
import { useEffect, useRef, useState } from 'react'
import { FingerPrintIcon } from '@heroicons/react/24/outline'
import { supabase } from '../lib/supabase'
import { focusRing } from './ui'

function LockScreen({ onUnlock }: { onUnlock: () => Promise<boolean> }) {
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const asked = useRef(false)

  async function tryUnlock() {
    setBusy(true)
    setFailed(false)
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
    <main className="relative flex min-h-svh flex-col items-center justify-between overflow-hidden px-6 pt-[calc(4rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] text-center">
      {/* The EB icon's gradient as a soft glow behind everything */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(90% 60% at 50% 20%, rgb(30 58 138 / 0.55) 0%, transparent 70%)' }}
      />

      <div className="relative flex flex-col items-center gap-5">
        <img src="/icons/icon-192.png" alt="" className="size-24 rounded-[28px] shadow-[0_18px_50px_rgb(30_58_138_/_0.6)]" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-muted">EdoBu is locked</p>
        </div>
      </div>

      <div className="relative flex flex-col items-center gap-4">
        <button
          onClick={tryUnlock}
          disabled={busy}
          aria-label="Unlock with fingerprint"
          className={`press relative grid size-24 place-items-center rounded-full border border-accent/30 bg-accent/10 text-accent disabled:opacity-70 ${focusRing}`}
        >
          {/* A gentle pulse while waiting for the fingerprint (skipped with reduce motion) */}
          {busy && <span aria-hidden="true" className="absolute inset-0 rounded-full border border-accent/50 motion-safe:animate-ping" />}
          <FingerPrintIcon className="size-12" aria-hidden="true" />
        </button>
        <p className="text-sm text-muted" aria-live="polite">
          {busy ? 'Touch the fingerprint sensor…' : failed ? 'Not unlocked. Tap the fingerprint to try again.' : 'Tap to unlock'}
        </p>
      </div>

      <button
        onClick={() => supabase.auth.signOut()}
        className={`press relative rounded-xl px-3 py-2 text-sm text-muted ${focusRing}`}
      >
        Log out instead
      </button>
    </main>
  )
}

export default LockScreen
