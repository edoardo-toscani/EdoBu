// The app shell: login screen when logged out; when logged in, the screens,
// the bottom navigation and the add/edit panel.
import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import BottomNav from './components/BottomNav'
import Sheet from './components/Sheet'
import TransactionForm from './components/TransactionForm'
import { loadCategories } from './lib/categories'
import { useRoute } from './lib/route'
import { supabase } from './lib/supabase'
import type { Category, Transaction } from './lib/types'
import Login from './Login'
import Home from './screens/Home'
import ImportScreen from './screens/ImportScreen'
import Settings from './screens/Settings'
import Transactions from './screens/Transactions'

function App() {
  // undefined = still checking, null = logged out, Session = logged in
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    // Was I already logged in? (Supabase remembers the login on this device.)
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    // Update whenever I log in or out.
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession))
    return () => data.subscription.unsubscribe()
  }, [])

  if (session === undefined) return null // brief blank moment while checking
  if (session === null) return <Login />
  return <LoggedIn email={session.user.email ?? ''} />
}

function LoggedIn({ email }: { email: string }) {
  const route = useRoute()
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null) // what the panel shows
  const [version, setVersion] = useState(0) // goes up after each change so lists reload
  const [toast, setToast] = useState('') // short confirmation, e.g. "Saved"

  useEffect(() => {
    loadCategories()
      .then(setCategories)
      .catch((e: Error) => setLoadError(e.message))
  }, [])

  // Hide the confirmation after 2 seconds
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 2000)
    return () => clearTimeout(timer)
  }, [toast])

  const closeSheet = useCallback(() => setEditing(null), [])

  function handleDone(message: string) {
    setEditing(null)
    setVersion((v) => v + 1)
    setToast(message)
  }

  if (loadError) {
    return (
      <p role="alert" className="mx-auto max-w-md px-4 py-8 text-margin-red">
        ⚠ Couldn't load your categories: {loadError}. Check your connection and reload the page.
      </p>
    )
  }
  if (!categories) return null

  const screenProps = { categories, version, onEdit: setEditing }

  return (
    <>
      <main className="mx-auto max-w-md px-4 pt-6 pb-32">
        {route === 'home' && <Home {...screenProps} />}
        {route === 'transactions' && <Transactions {...screenProps} />}
        {route === 'import' && <ImportScreen />}
        {route === 'settings' && <Settings email={email} />}
      </main>

      <BottomNav route={route} onAdd={() => setEditing('new')} />

      {editing && (
        <Sheet title={editing === 'new' ? 'Add transaction' : 'Edit transaction'} onClose={closeSheet}>
          <TransactionForm
            categories={categories}
            transaction={editing === 'new' ? null : editing}
            onDone={handleDone}
          />
        </Sheet>
      )}

      {/* Confirmation message, also read out by screen readers */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center">
        {toast && <p className="rounded-full bg-graphite px-4 py-2 font-semibold text-paper shadow-md">{toast}</p>}
      </div>
    </>
  )
}

export default App
