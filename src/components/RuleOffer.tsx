// After I re-categorize an imported transaction: "Always put X in Y?" -> one tap makes a rule.
import { useState, type FormEvent } from 'react'
import { saveRule } from '../lib/rules'
import type { Category } from '../lib/types'
import ErrorText from './ErrorText'
import { fieldClass, primaryButton, secondaryButton } from './ui'

export type RuleOfferInfo = { matchText: string; categoryId: string }

type Props = { offer: RuleOfferInfo; categories: Category[]; onDone: (message: string) => void; onSkip: () => void }

function RuleOffer({ offer, categories, onDone, onSkip }: Props) {
  const [matchText, setMatchText] = useState(offer.matchText)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const categoryName = categories.find((c) => c.id === offer.categoryId)?.name ?? 'this category'

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    const text = matchText.trim()
    if (!text) return setError('Type the text to look for.')
    setBusy(true)
    const problem = await saveRule(null, { match_text: text, category_id: offer.categoryId })
    setBusy(false)
    if (problem) return setError(problem)
    onDone('Rule created')
  }

  return (
    <form onSubmit={handleCreate} className="flex flex-col gap-4">
      <p>
        Next time, put imported transactions containing this text in <span className="font-semibold">{categoryName}</span>:
      </p>
      <label className="flex flex-col gap-1">
        <span className="sr-only">Text to look for</span>
        <input value={matchText} onChange={(e) => setMatchText(e.target.value)} className={fieldClass} />
        <span className="text-[13px] text-pencil">Shorten it if it has dates or codes, e.g. keep just the shop name.</span>
      </label>
      {error && <ErrorText>{error}</ErrorText>}
      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? 'Creating…' : 'Create rule'}
      </button>
      <button type="button" onClick={onSkip} className={secondaryButton}>
        Not now
      </button>
    </form>
  )
}

export default RuleOffer
