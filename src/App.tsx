// The app shell: login screen when logged out; when logged in, the screens,
// the bottom navigation and the add/edit panel.
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import BottomNav from './components/BottomNav'
import LockScreen from './components/LockScreen'
import RuleOffer, { type RuleOfferInfo } from './components/RuleOffer'
import SideMenu from './components/SideMenu'
import Sheet from './components/Sheet'
import TransactionDetail from './components/TransactionDetail'
import TransactionForm from './components/TransactionForm'
import PaybackSheet from './components/PaybackSheet'
import { useAppLock } from './lib/appLock'
import { describe, finishConnect, syncOnce, useAutoSync, type SyncResult } from './lib/bank'
import { budgetWarning } from './lib/budgets'
import { fetchCategories, loadCategories, setColourGroups } from './lib/categories'
import { fetchGroups } from './lib/groups'
import { OpenMenuContext } from './lib/menu'
import { PrivacyContext, amountsHidden, setAmountsHidden } from './lib/privacy'
import { useRoute } from './lib/route'
import { loadRules, matchRule } from './lib/rules'
import { supabase } from './lib/supabase'
import type { Category, Group, Transaction } from './lib/types'
import Login from './Login'
import Bank, { type BankNotice } from './screens/Bank'
import Categories from './screens/Categories'
import Groups from './screens/Groups'
import Home from './screens/Home'
import ImportScreen from './screens/ImportScreen'
import Insights from './screens/Insights'
import Notifications from './screens/Notifications'
import Plan from './screens/Plan'
import Review from './screens/Review'
import Rules from './screens/Rules'
import Transactions from './screens/Transactions'
import { SkeletonRows } from './components/Skeleton'

// Uses the chart library, so it loads only when opened
const Trends = lazy(() => import('./screens/Trends'))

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
  return <Unlocked email={session.user.email ?? ''} />
}

/**
 * The fingerprint lock (if turned on in Settings). While locked, the app stays
 * loaded but hidden, so after unlocking I'm exactly where I left off.
 */
function Unlocked({ email }: { email: string }) {
  const { locked, unlock } = useAppLock()
  return (
    <>
      {locked && <LockScreen onUnlock={unlock} />}
      <div hidden={locked}>
        <LoggedIn email={email} />
      </div>
    </>
  )
}

function LoggedIn({ email }: { email: string }) {
  const route = useRoute()
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [groups, setGroups] = useState<Group[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [viewing, setViewing] = useState<Transaction | null>(null) // transaction detail open
  const [editing, setEditing] = useState<Transaction | 'new' | null>(null) // what the edit panel shows
  const [payingBack, setPayingBack] = useState<Transaction | null>(null) // "Paid back for…" open
  const [version, setVersion] = useState(0) // goes up after each change so lists reload
  const [toast, setToast] = useState('') // short confirmation, e.g. "Saved"
  const [ruleOffer, setRuleOffer] = useState<RuleOfferInfo | null>(null) // "Always put X in Y?"
  const closeRuleOffer = useCallback(() => setRuleOffer(null), [])

  useEffect(() => {
    // Categories first: for a new account this also creates the starting groups
    loadCategories()
      .then(async (loaded) => {
        const loadedGroups = await fetchGroups()
        setColourGroups(loadedGroups) // categories show their group's colour
        setGroups(loadedGroups)
        setCategories(loaded)
      })
      .catch((e: Error) => setLoadError(e.message))
  }, [])

  // Hide the confirmation after 2 seconds
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), toast.length > 12 ? 3500 : 2000)
    return () => clearTimeout(timer)
  }, [toast])

  // --- N26 sync ---
  // Coming back from N26's approval: edo-bu.vercel.app/?code=…&state=… (or ?error=…)
  const [bankReturn] = useState(readBankReturn)
  const [bankNotice, setBankNotice] = useState<BankNotice>(() => {
    if (!bankReturn) return null
    // A fixed sentence: never show text that came in through the address bar
    if (bankReturn.failed) return { tone: 'error', text: 'N26 didn’t give access, so nothing was connected. You can try again.' }
    return { tone: 'info', text: 'Finishing the connection and fetching your payments…' }
  })
  const afterSync = useCallback((result: SyncResult) => {
    if (result.added > 0) setVersion((v) => v + 1)
    if (result.added > 0 || result.expired) setToast(`N26: ${describe(result)}`)
  }, [])
  useAutoSync(categories, afterSync)

  const bankReturnHandled = useRef(false)
  useEffect(() => {
    if (!bankReturn || !categories || bankReturnHandled.current) return
    bankReturnHandled.current = true
    // Take the one-time code out of the address bar and go to the Bank screen
    window.history.replaceState(null, '', '/#/bank')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    if (!bankReturn.code) return
    finishConnect(bankReturn.code, bankReturn.state)
      .then(() => syncOnce(categories))
      .then((result) => {
        setVersion((v) => v + 1)
        setBankNotice({ tone: 'good', text: `Connected to N26! ${describe(result)}` })
      })
      .catch((e: Error) => {
        setVersion((v) => v + 1)
        setBankNotice({ tone: 'error', text: e.message })
      })
  }, [bankReturn, categories])

  const closeSheet = useCallback(() => setEditing(null), [])
  const closeDetail = useCallback(() => setViewing(null), [])
  const [menuOpen, setMenuOpen] = useState(false) // the slide-in menu
  // "Hide amounts" (the eye button): changing it re-draws every screen
  const [amountsAreHidden, setAmountsAreHidden] = useState(amountsHidden)
  const privacy = useMemo(
    () => ({
      hidden: amountsAreHidden,
      toggle: () => {
        setAmountsHidden(!amountsAreHidden)
        setAmountsAreHidden(!amountsAreHidden)
      },
    }),
    [amountsAreHidden],
  )
  const openMenu = useCallback(() => setMenuOpen(true), [])
  const closeMenu = useCallback(() => setMenuOpen(false), [])

  function handleDone(message: string, offer?: RuleOfferInfo, spentIn: string[] = []) {
    setEditing(null)
    setVersion((v) => v + 1)
    setToast(message)
    // If this pushed a budget to 90%+ (or over), say so: "Saved · Food out at 92% of budget"
    if (spentIn.length && categories && groups) {
      budgetWarning(spentIn, categories, groups)
        .then((warning) => warning && setToast(`${message} · ${warning}`))
        .catch(() => {}) // a nice-to-have; the save itself already worked
    }
    if (!offer) return
    // Only offer a rule if no existing rule already sorts it that way
    loadRules()
      .then((rules) => {
        if (matchRule(offer.matchText, rules) !== offer.categoryId) setRuleOffer(offer)
      })
      .catch(() => {}) // the offer is a nice-to-have; skip it if rules can't load
  }

  // After a category or rule changes: reload categories (names/colours show
  // everywhere) and bump version so lists reload too.
  function handleSettingsChanged(message: string) {
    Promise.all([fetchCategories(), fetchGroups()])
      .then(([fresh, freshGroups]) => {
        setColourGroups(freshGroups)
        setCategories(fresh)
        setGroups(freshGroups)
        setVersion((v) => v + 1)
        setToast(message)
      })
      .catch((e: Error) => setLoadError(e.message))
  }

  if (loadError) {
    return (
      <p role="alert" className="mx-auto max-w-md px-4 py-8 text-danger">
        ⚠ Couldn't load your categories: {loadError}. Check your connection and reload the page.
      </p>
    )
  }
  if (!categories || !groups) return null

  // Tapping a transaction anywhere opens its detail view; Edit there opens the form
  const screenProps = { categories, version, onOpen: setViewing }

  return (
    <PrivacyContext.Provider value={privacy}>
    <OpenMenuContext.Provider value={openMenu}>
      {/* The dashboard gets two columns on a laptop (max ~1100px); other screens stay phone-width */}
      <main className={`mx-auto px-4 pt-6 pb-32 ${route === 'home' ? 'max-w-[1100px]' : 'max-w-md'}`}>
        {route === 'home' && <Home {...screenProps} groups={groups} />}
        {route === 'transactions' && <Transactions {...screenProps} />}
        {route === 'insights' && <Insights categories={categories} groups={groups} version={version} onOpen={setViewing} />}
        {route === 'import' && (
          <ImportScreen
            categories={categories}
            onImported={(message) => {
              setVersion((v) => v + 1)
              setToast(message)
            }}
          />
        )}
        {route === 'categories' && (
          <Categories categories={categories} groups={groups} onChanged={handleSettingsChanged} />
        )}
        {route === 'groups' && <Groups groups={groups} categories={categories} onChanged={handleSettingsChanged} />}
        {route === 'rules' && <Rules categories={categories} version={version} onChanged={handleSettingsChanged} />}
        {route === 'bank' && (
          <Bank
            categories={categories}
            version={version}
            notice={bankNotice}
            onSynced={afterSync}
            onChanged={() => {
              setBankNotice(null)
              setVersion((v) => v + 1)
              setToast('N26 disconnected')
            }}
          />
        )}
        {route === 'trends' && (
          <Suspense
            fallback={
              <div className="card p-[18px]">
                <SkeletonRows count={5} />
              </div>
            }
          >
            <Trends categories={categories} groups={groups} version={version} onOpen={setViewing} />
          </Suspense>
        )}
        {route === 'notifications' && <Notifications onChanged={setToast} />}
        {route === 'review' && (
          <Review
            categories={categories}
            version={version}
            onOpen={setViewing}
            onChanged={(message) => {
              setVersion((v) => v + 1)
              setToast(message)
            }}
          />
        )}
        {route === 'plan' && (
          <Plan categories={categories} groups={groups} version={version} onChanged={handleSettingsChanged} onOpen={setViewing} />
        )}
      </main>

      <BottomNav route={route} onAdd={() => setEditing('new')} />
      <SideMenu open={menuOpen} route={route} email={email} onClose={closeMenu} />

      {viewing && (
        <TransactionDetail
          key={viewing.id}
          transaction={viewing}
          categories={categories}
          onOpen={setViewing}
          onEdit={(t) => {
            setViewing(null)
            setEditing(t)
          }}
          onPayback={(t) => {
            setViewing(null)
            setPayingBack(t)
          }}
          onClose={closeDetail}
        />
      )}

      {editing && (
        <Sheet title={editing === 'new' ? 'Add transaction' : 'Edit transaction'} onClose={closeSheet}>
          <TransactionForm
            categories={categories}
            transaction={editing === 'new' ? null : editing}
            onDone={handleDone}
          />
        </Sheet>
      )}

      {payingBack && (
        <PaybackSheet
          key={payingBack.id}
          refund={payingBack}
          categories={categories}
          onDone={(message) => {
            setPayingBack(null)
            setVersion((v) => v + 1)
            setToast(message)
          }}
          onClose={() => setPayingBack(null)}
        />
      )}

      {ruleOffer && (
        <Sheet title="Make it automatic?" onClose={closeRuleOffer}>
          <RuleOffer
            offer={ruleOffer}
            categories={categories}
            onSkip={closeRuleOffer}
            onDone={(message) => {
              setRuleOffer(null)
              setToast(message)
            }}
          />
        </Sheet>
      )}

      {/* Confirmation message, also read out by screen readers */}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-28 z-50 flex justify-center">
        {toast && <p className="rounded-full bg-fg px-4 py-2 font-semibold text-canvas shadow-md">{toast}</p>}
      </div>
    </OpenMenuContext.Provider>
    </PrivacyContext.Provider>
  )
}

/** The address N26 sends me back to: ?code=…&state=… on success, ?error=… if not. */
function readBankReturn() {
  const params = new URLSearchParams(window.location.search)
  const state = params.get('state')
  const code = params.get('code')
  const failed = params.get('error')
  if (!state || (!code && !failed)) return null
  return { state, code, failed }
}

export default App
