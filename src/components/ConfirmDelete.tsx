// "Delete …" link that asks a second time before deleting, so it can't happen by accident.
import { useState, type ReactNode } from 'react'
import { focusRing } from './ui'

type Props = {
  label: string // e.g. "Delete category"
  question: ReactNode // e.g. "Delete “Gaming”? This can't be undone."
  busy: boolean
  onOpen?: () => void // e.g. to count what will be affected
  onConfirm: () => void
}

function ConfirmDelete({ label, question, busy, onOpen, onConfirm }: Props) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => {
          setAsking(true)
          onOpen?.()
        }}
        className={`self-center rounded-md px-3 py-2 text-pencil underline underline-offset-4 ${focusRing}`}
      >
        {label}
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-3 border-t border-grid pt-4" role="group" aria-label={label}>
      <p>{question}</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setAsking(false)} className={`rounded-md border border-grid py-3 font-semibold ${focusRing}`}>
          Keep it
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className={`rounded-md bg-graphite py-3 font-semibold text-paper disabled:opacity-60 ${focusRing}`}
        >
          {busy ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </div>
  )
}

export default ConfirmDelete
