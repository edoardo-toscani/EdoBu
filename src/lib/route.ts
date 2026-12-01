// Very small "router": the screen is chosen by the part of the address after #,
// e.g. edo-bu.vercel.app/#/transactions. Using the address means the phone's
// back button works and each screen has its own link.
import { useEffect, useState } from 'react'

export type Route = 'home' | 'transactions' | 'import' | 'settings' | 'categories' | 'groups' | 'rules' | 'budgets'

const ROUTES: Route[] = ['transactions', 'import', 'settings', 'categories', 'groups', 'rules', 'budgets']

function readRoute(): Route {
  const name = window.location.hash.replace('#/', '')
  return ROUTES.find((r) => r === name) ?? 'home'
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
