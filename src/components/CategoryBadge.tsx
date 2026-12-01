// A category's icon in a rounded badge tinted with its group's hue (DESIGN.md "Icon badges").
import { categoryColour } from '../lib/categories'
import { ICONS, iconFor } from '../lib/icons'
import type { Category } from '../lib/types'

type Props = {
  category: Category | undefined // undefined = Uncategorized
  size?: number // px, default 40
  icon?: string // force an icon (e.g. "split")
}

export function IconSvg({ name, className }: { name: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className ?? 'size-[18px]'}
      dangerouslySetInnerHTML={{ __html: ICONS[name] ?? ICONS.dots }}
    />
  )
}

function CategoryBadge({ category, size = 40, icon }: Props) {
  const colour = categoryColour(category)
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center rounded-xl"
      style={{
        width: size,
        height: size,
        color: colour,
        // the hue at 16% strength as the background
        background: `color-mix(in srgb, ${colour} 16%, transparent)`,
      }}
    >
      <IconSvg name={icon ?? iconFor(category)} className={size >= 40 ? 'size-[19px]' : 'size-4'} />
    </span>
  )
}

export default CategoryBadge
