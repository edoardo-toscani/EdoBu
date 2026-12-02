// The top of every screen: the EB button (opens the menu), the title, and an
// optional action on the right (e.g. "New category").
import type { ReactNode } from 'react'
import { EyeIcon, EyeSlashIcon } from '@heroicons/react/24/outline'
import { useOpenMenu } from '../lib/menu'
import { usePrivacy } from '../lib/privacy'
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

/** The eye: hides every amount and percentage in the app (and shows them again) */
export function HideAmountsButton() {
  const { hidden, toggle } = usePrivacy()
  const Icon = hidden ? EyeSlashIcon : EyeIcon
  return (
    <button
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
      title={hidden ? 'Show amounts' : 'Hide amounts'}
      className={`press grid size-10 shrink-0 place-items-center rounded-xl bg-raised text-accent aria-pressed:bg-accent/20 ${focusRing}`}
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  )
}

function ScreenHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <header className="flex min-h-11 items-center gap-3">
      <MenuButton />
      <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{title}</h1>
      <div className="flex shrink-0 items-center gap-2">
        <HideAmountsButton />
        {action}
      </div>
    </header>
  )
}

export default ScreenHeader
