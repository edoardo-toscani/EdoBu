// Settings -> Rules: "if the description contains X -> category Y", grouped by category.
import { useCallback, useEffect, useState } from 'react'
import ErrorText from '../components/ErrorText'
import RuleForm from '../components/RuleForm'
import Sheet from '../components/Sheet'
import { focusRing, rowButton, secondaryButton } from '../components/ui'
import CategoryBadge from '../components/CategoryBadge'
import { loadRules } from '../lib/rules'
import type { Category, Rule } from '../lib/types'

type Props = { categories: Category[]; version: number; onChanged: (message: string) => void }

function Rules({ categories, version, onChanged }: Props) {
  const [rules, setRules] = useState<Rule[] | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Rule | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])

  // Reload whenever something changed (version goes up)
  useEffect(() => {
    loadRules()
      .then(setRules)
      .catch((e: Error) => setError(e.message))
  }, [version])

  // Group rules under their category, in the same order as the categories
  const groups = categories
    .map((category) => ({
      category,
      rules: (rules ?? [])
        .filter((r) => r.category_id === category.id)
        .sort((a, b) => a.match_text.localeCompare(b.match_text)),
    }))
    .filter((g) => g.rules.length > 0)

  return (
    <div className="flex flex-col gap-[14px]">
      <a href="#/settings" className={`self-start rounded text-accent ${focusRing}`}>
        ‹ Settings
      </a>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold">Rules</h1>
        <button onClick={() => setEditing('new')} className={secondaryButton}>
          New rule
        </button>
      </div>
      <p className="text-muted">
        When an imported transaction's description contains the text, it goes into that category automatically.
      </p>

      {error && <ErrorText>Couldn't load rules: {error}. Check your connection and reload the page.</ErrorText>}

      {rules && groups.length === 0 && (
        <p className="card px-5 py-8 text-muted">
          No rules yet. Tap New rule to add one, like Glovo → Food delivery.
        </p>
      )}

      {groups.map(({ category, rules }) => (
        <section key={category.id} className="card px-[18px] pt-3.5 pb-1.5">
          <h2 className="flex items-center gap-2.5 text-sm font-semibold">
            <CategoryBadge category={category} size={30} />
            {category.name}
          </h2>
          <ul className="divide-y divide-line">
            {rules.map((rule) => (
              <li key={rule.id}>
                <button
                  onClick={() => setEditing(rule)}
                  className={rowButton}
                >
                  <span className="flex-1">
                    <span className="text-muted">contains </span>
                    {rule.match_text}
                  </span>
                  <span className="text-muted" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {editing && (
        <Sheet title={editing === 'new' ? 'New rule' : 'Edit rule'} onClose={close}>
          <RuleForm
            rule={editing === 'new' ? null : editing}
            categories={categories}
            onDone={(message) => {
              setEditing(null)
              onChanged(message)
            }}
          />
        </Sheet>
      )}
    </div>
  )
}

export default Rules
