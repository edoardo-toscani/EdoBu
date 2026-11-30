// Shared Tailwind class lists, so every form and button looks the same.

export const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-ink/40'

export const fieldClass =
  'w-full rounded-md border border-grid bg-paper px-3 py-3 text-base text-graphite outline-none focus:border-ink focus-visible:ring-2 focus-visible:ring-ink/30'

export const primaryButton = `w-full rounded-md bg-ink px-4 py-3 text-base font-semibold text-paper disabled:opacity-60 ${focusRing} focus-visible:ring-offset-2 focus-visible:ring-offset-paper`

export const secondaryButton = `rounded-md border border-grid px-4 py-2.5 font-semibold text-ink ${focusRing}`
