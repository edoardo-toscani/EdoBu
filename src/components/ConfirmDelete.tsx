// "Delete …" link that asks a second time before deleting, so it can't happen by accident.
import { useState, type ReactNode } from 'react'
import { focusRing } from './ui'

type Props = {
  label: string // e.g. "Delete category"
  question: ReactNode // e.g. "Delete “Gaming”? This can't be undone."
  busy: boolean
  onOpen?: () => void // e.g. to count what will be affected
  onConfirm: () => void
  confirmLabel?: string // default "Delete"
  busyLabel?: string // default "Deleting…"
}

function ConfirmDelete({ label, question, busy, onOpen, onConfirm, confirmLabel = 'Delete', busyLabel = 'Deleting…' }: Props) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => {
          setAsking(true)
          onOpen?.()
        }}
        className={`press self-center rounded-xl px-3 py-2 text-sm font-medium text-danger ${focusRing}`}
      >
        {label}
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-4" role="group" aria-label={label}>
      <p>{question}</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setAsking(false)} className={`press rounded-[14px] border border-line bg-raised py-3 font-semibold ${focusRing}`}>
          Keep it
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`press rounded-[14px] bg-danger/15 py-3 font-semibold text-danger disabled:opacity-60 ${focusRing}`}
        >
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </div>
  )
}

export default ConfirmDelete
