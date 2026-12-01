// Login screen: email + password. There is no sign-up here on purpose:
// the only account is created in the Supabase dashboard.
import { useState, type FormEvent } from 'react'
import ErrorText from './components/ErrorText'
import { fieldClass, primaryButton } from './components/ui'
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

  return (
    <main className="mx-auto flex min-h-svh max-w-sm flex-col justify-center gap-8 px-[18px] py-8">
      {/* Brand: the EB icon and the app's promise */}
      <div className="flex flex-col items-center gap-4 text-center">
        <img src="/icons/icon-192.png" alt="" className="size-20 rounded-[22px] shadow-[0_12px_30px_rgb(30_58_138_/_0.45)]" />
        <div>
          <p className="text-3xl font-bold tracking-tight">EdoBu</p>
          <p className="mt-1 text-muted">Where my money goes</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="card flex flex-col gap-4 p-[18px]">
        <h1 className="text-lg font-semibold">Log in</h1>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={fieldClass}
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-muted">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={fieldClass}
          />
        </label>

        {error && <ErrorText>{error}</ErrorText>}

        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </main>
  )
}

export default Login
