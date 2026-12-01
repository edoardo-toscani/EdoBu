// Bottom navigation (DESIGN.md "Midnight"): a floating, blurred pill with the daily
// tabs — Home · Activity · [+] · Plan · Insights. Heroicons: outline normally, solid
// with a soft glow for the active tab. Everything else lives in the slide-in menu.
import type { ComponentType, SVGProps } from 'react'
import {
  ChartPieIcon as PlanOutline,
  SparklesIcon as InsightsOutline,
  HomeIcon as HomeOutline,
  QueueListIcon as ActivityOutline,
} from '@heroicons/react/24/outline'
import {
  ChartPieIcon as PlanSolid,
  SparklesIcon as InsightsSolid,
  HomeIcon as HomeSolid,
  PlusIcon,
  QueueListIcon as ActivitySolid,
} from '@heroicons/react/24/solid'
import type { Route } from '../lib/route'
import { focusRing } from './ui'

type Icon = ComponentType<SVGProps<SVGSVGElement>>
type Props = { route: Route; onAdd: () => void }

function BottomNav({ route, onAdd }: Props) {
  const link = (to: Route, label: string, Outline: Icon, Solid: Icon) => {
    const active = route === to
    const Icon = active ? Solid : Outline
    return (
      <li>
        <a
          href={to === 'home' ? '#/' : `#/${to}`}
          aria-current={active ? 'page' : undefined}
          className={`press flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-semibold text-muted aria-[current=page]:text-fg ${focusRing}`}
        >
          <span
            className={`grid h-8 w-[52px] place-items-center rounded-xl transition-colors ${active ? 'bg-accent/15 text-accent shadow-[0_0_18px_rgb(143_176_255_/_0.22)]' : ''}`}
          >
            <Icon className="size-6" aria-hidden="true" />
          </span>
          {label}
        </a>
      </li>
    )
  }

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <ul className="mx-auto grid h-[70px] max-w-md grid-cols-5 items-center rounded-[26px] border border-line bg-[#121a30]/80 px-1.5 shadow-[0_12px_30px_rgb(0_0_0_/_0.5)] backdrop-blur-xl">
        {link('home', 'Home', HomeOutline, HomeSolid)}
        {link('transactions', 'Activity', ActivityOutline, ActivitySolid)}
        <li className="flex justify-center">
          {/* The most prominent control: adding must take under 10 seconds */}
          <button
            onClick={onAdd}
            aria-label="Add transaction"
            className={`press btn-primary grid size-[52px] place-items-center rounded-[18px] ${focusRing}`}
          >
            <PlusIcon className="size-[26px]" aria-hidden="true" />
          </button>
        </li>
        {link('plan', 'Plan', PlanOutline, PlanSolid)}
        {link('insights', 'Insights', InsightsOutline, InsightsSolid)}
      </ul>
    </nav>
  )
}

export default BottomNav
