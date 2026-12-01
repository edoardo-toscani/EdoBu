// Settings: categories, rules, and my account.
import { focusRing, secondaryButton } from '../components/ui'
import { supabase } from '../lib/supabase'

function Settings({ email }: { email: string }) {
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
