// A panel that slides up from the bottom of the screen (centred on desktop).
// Closes with the Escape key, the Close button, or by tapping the dimmed background.
import { useEffect, type ReactNode } from 'react'

type Props = { title: string; onClose: () => void; children: ReactNode }

function Sheet({ title, onClose, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden' // don't scroll the page behind the panel
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
      className="fixed inset-0 z-40 flex items-end justify-center sm:items-center"
    >
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div className="sheet-in relative max-h-[92svh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-paper px-4 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:rounded-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="sheet-title" className="text-lg font-semibold">
            {title}
          </h2>
          <button
            onClick={onClose}
            className="rounded-md px-2 py-1 text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
          >
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export default Sheet
