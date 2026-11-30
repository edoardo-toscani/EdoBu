// Settings: who I'm logged in as, and log out.
// Managing categories and rules comes in milestone 4.
import { supabase } from '../lib/supabase'

function Settings({ email }: { email: string }) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section className="flex flex-col gap-3 border-b border-grid pb-5">
        <h2 className="text-lg font-semibold">Account</h2>
        <p>
          Logged in as <span className="font-semibold">{email}</span>
        </p>
        <button
          onClick={() => supabase.auth.signOut()}
          className="self-start rounded-md border border-grid px-4 py-2.5 font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
        >
          Log out
        </button>
      </section>
    </div>
  )
}

export default Settings
