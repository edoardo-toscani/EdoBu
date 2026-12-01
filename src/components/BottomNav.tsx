// Bottom navigation (DESIGN.md "Midnight"): a floating, blurred pill with
// Home · Transactions · [+] · Import · Settings. The + is the most prominent control.
import type { Route } from '../lib/route'
import { HomeIcon, ImportIcon, ListIcon, PlusIcon, SettingsIcon } from './Icons'
import { focusRing } from './ui'

type Props = { route: Route; onAdd: () => void }

// Categories, Groups and Rules live inside Settings, so Settings stays highlighted there
const SECTION: Partial<Record<Route, Route>> = { categories: 'settings', groups: 'settings', rules: 'settings', budgets: 'settings' }

function BottomNav({ route, onAdd }: Props) {
  const section = SECTION[route] ?? route
  const link = (to: Route, label: string, Icon: typeof HomeIcon) => (
    <li>
      <a
        href={to === 'home' ? '#/' : `#/${to}`}
        aria-current={section === to ? 'page' : undefined}
        className={`press flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium text-muted aria-[current=page]:text-accent ${focusRing}`}
      >
        <Icon className="size-[22px]" />
        {label}
      </a>
    </li>
  )

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
    >
      <ul className="mx-auto grid h-[66px] max-w-md grid-cols-5 items-center rounded-3xl border border-line bg-[#121a30]/80 px-1 shadow-[0_12px_30px_rgb(0_0_0_/_0.5)] backdrop-blur-xl">
        {link('home', 'Home', HomeIcon)}
        {link('transactions', 'Transactions', ListIcon)}
        <li className="flex justify-center">
          {/* The most prominent control: adding must take under 10 seconds */}
          <button
            onClick={onAdd}
            aria-label="Add transaction"
            className={`press btn-primary grid size-[50px] place-items-center rounded-[17px] ${focusRing}`}
          >
            <PlusIcon className="size-6" />
          </button>
        </li>
        {link('import', 'Import', ImportIcon)}
        {link('settings', 'Settings', SettingsIcon)}
      </ul>
    </nav>
  )
}

export default BottomNav
