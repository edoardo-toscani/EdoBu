// Bottom navigation from DESIGN.md: Home · Transactions · [+] · Import · Settings
import type { Route } from '../lib/route'
import { HomeIcon, ImportIcon, ListIcon, PlusIcon, SettingsIcon } from './Icons'

type Props = { route: Route; onAdd: () => void }

// Categories, Groups and Rules live inside Settings, so Settings stays highlighted there
const SECTION: Partial<Record<Route, Route>> = { categories: 'settings', groups: 'settings', rules: 'settings' }

function BottomNav({ route, onAdd }: Props) {
  const section = SECTION[route] ?? route
  const link = (to: Route, label: string, Icon: typeof HomeIcon) => (
    <li>
      <a
        href={to === 'home' ? '#/' : `#/${to}`}
        aria-current={section === to ? 'page' : undefined}
        className="flex flex-col items-center gap-0.5 rounded-md py-2 text-[13px] text-pencil outline-none focus-visible:ring-2 focus-visible:ring-ink/40 aria-[current=page]:font-semibold aria-[current=page]:text-ink"
      >
        <Icon />
        {label}
      </a>
    </li>
  )

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-grid bg-paper pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-end px-2">
        {link('home', 'Home', HomeIcon)}
        {link('transactions', 'Transactions', ListIcon)}
        <li className="flex justify-center">
          {/* The most prominent control: adding must take under 10 seconds */}
          <button
            onClick={onAdd}
            className="mb-1 flex flex-col items-center gap-0.5 rounded-md text-[13px] font-semibold text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
          >
            <span className="-mt-5 flex size-14 items-center justify-center rounded-full bg-ink text-paper shadow-md">
              <PlusIcon className="size-7" />
            </span>
            Add
          </button>
        </li>
        {link('import', 'Import', ImportIcon)}
        {link('settings', 'Settings', SettingsIcon)}
      </ul>
    </nav>
  )
}

export default BottomNav
