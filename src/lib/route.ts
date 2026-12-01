// Very small "router": the screen is chosen by the part of the address after #,
// e.g. edo-bu.vercel.app/#/transactions. Using the address means the phone's
// back button works and each screen has its own link.
import { useEffect, useState } from 'react'

export type Route = 'home' | 'transactions' | 'plan' | 'insights' | 'import' | 'categories' | 'groups' | 'rules' | 'bank' | 'review' | 'trends' | 'notifications'

const ROUTES: Route[] = ['transactions', 'plan', 'insights', 'import', 'categories', 'groups', 'rules', 'bank', 'review', 'trends', 'notifications']

/** Old addresses that moved when the menu was introduced (Dec 2026) */
const MOVED: Record<string, Route> = { budgets: 'plan', settings: 'home' }

function readRoute(): Route {
  const name = window.location.hash.replace('#/', '')
  return MOVED[name] ?? ROUTES.find((r) => r === name) ?? 'home'
}

export function useRoute(): Route {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const update = () => {
      setRoute(readRoute())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return route
}
