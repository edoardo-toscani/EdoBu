// A panel that slides up from the bottom of the screen (centred on desktop).
// Closes with the Escape key, the Close button, or by tapping the dimmed background.
import { useEffect, type ReactNode } from 'react'
import { focusRing } from './ui'

type Props = { title: string; onClose: () => void; children: ReactNode }

function Sheet({ title, onClose, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const before = document.body.style.overflow // a sheet on top of a sheet gives it back as it was
    document.body.style.overflow = 'hidden' // don't scroll the page behind the panel
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = before
    }
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
      className="fixed inset-0 z-40 flex items-end justify-center sm:items-center"
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div className="sheet-in relative max-h-[92svh] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-line bg-gradient-to-b from-surface to-[#0e1528] px-[18px] pt-2.5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-[0_-10px_40px_rgb(0_0_0_/_0.5)] sm:rounded-[28px]">
        {/* Grab handle, like native sheets */}
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/15" aria-hidden="true" />
        <div className="mb-4 flex items-center justify-between">
          <h2 id="sheet-title" className="text-lg font-semibold">
            {title}
          </h2>
          <button onClick={onClose} className={`press rounded-xl bg-raised px-3 py-1.5 text-sm font-medium text-muted ${focusRing}`}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export default Sheet
