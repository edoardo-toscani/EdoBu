// Login screen: email + password. There is no sign-up here on purpose:
// the only account is created in the Supabase dashboard.
import { useState, type FormEvent } from 'react'
import { supabase } from './lib/supabase'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setError(
        error.message === 'Invalid login credentials'
          ? 'Email or password is wrong. Check both and try again.'
          : `Couldn't log in: ${error.message}`,
      )
    }
    // On success, App notices the new session and shows the home screen.
    setBusy(false)
  }

  const inputClass =
    'w-full rounded-md border border-grid bg-paper px-3 py-3 text-base text-graphite ' +
    'outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-ink/30'

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-8 px-4 py-8">
      <div className="squared rounded-lg border border-grid px-5 py-8">
        <p className="text-[40px] leading-none font-semibold text-ink">EdoBu</p>
        <p className="mt-2 text-pencil">Where my money goes</p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Log in</h1>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-pencil">Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-pencil">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>

        {error && (
          <p role="alert" className="flex items-start gap-2 text-sm text-margin-red">
            <span aria-hidden="true">⚠</span>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="rounded-md bg-ink px-4 py-3 text-base font-semibold text-paper outline-none focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:opacity-60"
        >
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </main>
  )
}

export default Login
