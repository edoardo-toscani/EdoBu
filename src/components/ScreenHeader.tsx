// The top of every screen: the EB button (opens the menu), the title, and an
// optional action on the right (e.g. "New category").
import type { ReactNode } from 'react'
import { useOpenMenu } from '../lib/menu'
import { focusRing } from './ui'

/** The EB icon as a button: opens the slide-in menu */
export function MenuButton() {
  const openMenu = useOpenMenu()
  return (
    <button
      onClick={openMenu}
      aria-label="Open menu"
      className={`press size-10 shrink-0 overflow-hidden rounded-[13px] shadow-[0_6px_16px_rgb(30_58_138_/_0.5)] ${focusRing}`}
    >
      <img src="/icons/icon-192.png" alt="" className="size-full" />
    </button>
  )
}

function ScreenHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex min-h-11 items-center gap-3">
      <MenuButton />
      <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{title}</h1>
      {action}
    </header>
  )
}

export default ScreenHeader
