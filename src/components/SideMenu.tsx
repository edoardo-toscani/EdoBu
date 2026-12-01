// The slide-in menu (opened with the EB button top-left): everything that isn't a
// daily tab — budgets, import, organising categories/groups/rules, the fingerprint
// lock and logging out. Closes with Escape, the X, a tap outside, or picking an item.
import { useEffect, useState, type ComponentType, type SVGProps } from 'react'
import {
  ArrowRightStartOnRectangleIcon,
  ArrowUpTrayIcon,
  BellIcon,
  BuildingLibraryIcon,
  ChartBarIcon,
  FingerPrintIcon,
  InboxIcon,
  Square3Stack3DIcon,
  TagIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { disableLock, enableLock, lockEnabled, lockSupported } from '../lib/appLock'
import type { Route } from '../lib/route'
import { supabase } from '../lib/supabase'
import ErrorText from './ErrorText'
import { MagicWandIcon, TargetIcon } from './PhosphorIcons'
import { focusRing } from './ui'

type Icon = ComponentType<SVGProps<SVGSVGElement>>
type Props = { open: boolean; route: Route; email: string; onClose: () => void }

function SideMenu({ open, route, email, onClose }: Props) {
  // Close with Escape; don't scroll the page behind
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

  const item = (to: Route, label: string, Icon: Icon, colour: string) => (
    <li>
      <a
        href={`#/${to}`}
        onClick={onClose}
        aria-current={route === to ? 'page' : undefined}
        className={`press flex items-center gap-3 rounded-[14px] px-2 py-2 text-[15px] font-medium aria-[current=page]:bg-accent/10 ${focusRing}`}
      >
        <span className="grid size-9 place-items-center rounded-[11px]" style={{ background: `${colour}22`, color: colour }}>
          <Icon className="size-[19px]" aria-hidden="true" />
        </span>
        {label}
      </a>
    </li>
  )
  const section = (title: string) => <h2 className="mx-2 mt-1 mb-1 text-[11px] font-semibold tracking-wide text-muted">{title}</h2>

  return (
    <div className={`fixed inset-0 z-50 ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
      {/* Dimmed background */}
      <div
        onClick={onClose}
        className={`absolute inset-0 bg-black/55 backdrop-blur-[3px] transition-opacity duration-200 ${open ? 'opacity-100' : 'opacity-0'}`}
      />
      <nav
        aria-label="Menu"
        inert={!open}
        className={`absolute inset-y-0 left-0 flex w-[min(300px,85vw)] flex-col gap-4 overflow-y-auto border-r border-line bg-gradient-to-b from-[#121a31] to-[#0d1427] px-4 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-6 shadow-[20px_0_50px_rgb(0_0_0_/_0.5)] transition-transform duration-250 ease-out motion-reduce:transition-none ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        {/* Me */}
        <div className="hero-card flex items-center gap-3 p-3.5">
          <img src="/icons/icon-192.png" alt="" className="size-12 rounded-[14px]" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">EdoBu</p>
            <p className="truncate text-xs text-white/70">{email}</p>
          </div>
          <button onClick={onClose} aria-label="Close menu" className={`press grid size-9 place-items-center rounded-xl bg-white/10 ${focusRing}`}>
            <XMarkIcon className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div>
          {section('Money')}
          <ul>
            {item('plan', 'Budgets and goal', TargetIcon, '#7fe0b0')}
            {item('trends', 'Trends', ChartBarIcon, '#6fd3e8')}
            {item('bank', 'Bank connection', BuildingLibraryIcon, '#8fb0ff')}
            {item('review', 'To review', InboxIcon, '#c9b6ff')}
            {item('import', 'Import from N26', ArrowUpTrayIcon, '#6fd3e8')}
          </ul>
        </div>
        <div>
          {section('Organise')}
          <ul>
            {item('categories', 'Categories', TagIcon, '#ffc27a')}
            {item('groups', 'Groups', Square3Stack3DIcon, '#f5a3c7')}
            {item('rules', 'Rules', MagicWandIcon, '#ff9e7a')}
          </ul>
        </div>
        <div>
          {section('Account')}
          <ul>{item('notifications', 'Notifications', BellIcon, '#ffc27a')}</ul>
          <LockSwitch email={email} />
          <button
            onClick={() => supabase.auth.signOut()}
            className={`press flex w-full items-center gap-3 rounded-[14px] px-2 py-2 text-left text-[15px] font-medium ${focusRing}`}
          >
            <span className="grid size-9 place-items-center rounded-[11px] bg-white/5 text-muted">
              <ArrowRightStartOnRectangleIcon className="size-[19px]" aria-hidden="true" />
            </span>
            Log out
          </button>
        </div>
      </nav>
    </div>
  )
}

/** "Fingerprint lock" with an on/off switch (per device). */
function LockSwitch({ email }: { email: string }) {
  const [supported, setSupported] = useState<boolean | null>(null) // null = still checking
  const [on, setOn] = useState(lockEnabled)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    lockSupported().then(setSupported)
  }, [])

  async function toggle() {
    setError('')
    if (on) {
      disableLock()
      return setOn(false)
    }
    setBusy(true)
    try {
      await enableLock(email) // the phone asks for the fingerprint/PIN once
      setOn(true)
    } catch {
      setError("The lock wasn't turned on: the fingerprint check was cancelled or failed. Try again.")
    }
    setBusy(false)
  }

  return (
    <div className="px-2 py-2">
      <div className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-[11px] bg-white/5 text-muted">
          <FingerPrintIcon className="size-[19px]" aria-hidden="true" />
        </span>
        <span className="flex-1">
          <span id="lock-label" className="block text-[15px] font-medium">
            Fingerprint lock
          </span>
          <span className="block text-[11px] text-muted">
            {supported === false ? 'Not available on this device' : 'After a minute away · this device'}
          </span>
        </span>
        <button
          role="switch"
          aria-checked={on}
          aria-labelledby="lock-label"
          onClick={toggle}
          disabled={busy || !supported}
          className={`relative h-7 w-12 shrink-0 rounded-full bg-raised transition-colors aria-checked:bg-accent disabled:opacity-50 ${focusRing}`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-fg shadow transition-transform ${on ? 'translate-x-5' : ''}`}
          />
        </button>
      </div>
      {error && (
        <div className="mt-2">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </div>
  )
}

export default SideMenu
