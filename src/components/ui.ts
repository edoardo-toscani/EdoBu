// Shared Tailwind class lists, so every form and button looks the same (DESIGN.md "Midnight").

export const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-accent'

export const fieldClass =
  'w-full rounded-[14px] border border-line bg-raised px-3.5 py-3 text-base text-fg outline-none placeholder:text-muted/60 focus:border-accent/60 focus-visible:ring-2 focus-visible:ring-accent/40'

export const primaryButton = `press btn-primary w-full rounded-[14px] px-4 py-3.5 text-base font-semibold disabled:opacity-60 ${focusRing} focus-visible:ring-offset-2 focus-visible:ring-offset-canvas`

export const secondaryButton = `press shrink-0 whitespace-nowrap rounded-[14px] border border-line bg-raised px-4 py-2.5 font-semibold text-accent ${focusRing}`

/** A tappable list row (transactions, categories, settings links) */
export const rowButton = `press flex w-full items-center gap-3 rounded-[14px] py-2.5 text-left ${focusRing}`

/** Short vibration to confirm an action, on phones that support it (DESIGN.md "Motion") */
export function haptic(): void {
  try {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.(10)
  } catch {
    // not supported: nothing to do
  }
}
