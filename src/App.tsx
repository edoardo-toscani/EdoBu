// The app shell: shows the login screen when logged out, the home screen when logged in.
import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import Login from './Login'

function App() {
  // undefined = still checking, null = logged out, Session = logged in
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    // Was I already logged in? (Supabase remembers the login on this device.)
    supabase.auth.getSession().then(({ data }) => setSession(data.session))

    // Update whenever I log in or out.
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return null // brief blank moment while checking
  if (session === null) return <Login />

  // Milestone 2 placeholder home screen. The real dashboard comes in milestone 6.
  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col gap-6 px-4 py-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">EdoBu</h1>
        <button
          onClick={() => supabase.auth.signOut()}
          className="rounded-md px-2 py-1 text-sm text-ink underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ink/40"
        >
          Log out
        </button>
      </header>

      <section className="squared rounded-lg border border-grid px-5 py-8">
        <p className="money text-[56px] leading-none font-semibold text-ink">€ 0,00</p>
        <p className="mt-2 text-pencil">left this month</p>
      </section>

      <p>
        You're logged in as <span className="font-semibold">{session.user.email}</span>.
      </p>
      <p className="text-pencil">Next: adding and listing transactions.</p>
    </main>
  )
}

export default App
