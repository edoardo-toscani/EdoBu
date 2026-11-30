// Settings -> Rules: "if the description contains X -> category Y", grouped by category.
import { useCallback, useEffect, useState } from 'react'
import ErrorText from '../components/ErrorText'
import RuleForm from '../components/RuleForm'
import Sheet from '../components/Sheet'
import { focusRing, secondaryButton } from '../components/ui'
import { categoryColour } from '../lib/categories'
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
    <div className="flex flex-col gap-6">
      <a href="#/settings" className={`self-start rounded text-ink ${focusRing}`}>
        ‹ Settings
      </a>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Rules</h1>
        <button onClick={() => setEditing('new')} className={secondaryButton}>
          New rule
        </button>
      </div>
      <p className="text-pencil">
        When an imported transaction's description contains the text, it goes into that category automatically.
      </p>

      {error && <ErrorText>Couldn't load rules: {error}. Check your connection and reload the page.</ErrorText>}

      {rules && groups.length === 0 && (
        <p className="squared rounded-lg border border-grid px-5 py-8 text-pencil">
          No rules yet. Tap New rule to add one, like Glovo → Food delivery.
        </p>
      )}

      {groups.map(({ category, rules }) => (
        <section key={category.id}>
          <h2 className="flex items-center gap-2 border-b border-grid pb-1 text-lg font-semibold">
            <span className="size-3 rounded-full" style={{ backgroundColor: categoryColour(category) }} aria-hidden="true" />
            {category.name}
          </h2>
          <ul>
            {rules.map((rule) => (
              <li key={rule.id}>
                <button
                  onClick={() => setEditing(rule)}
                  className={`flex w-full items-center gap-3 rounded-md py-3 text-left ${focusRing}`}
                >
                  <span className="flex-1">
                    <span className="text-pencil">contains </span>
                    {rule.match_text}
                  </span>
                  <span className="text-pencil" aria-hidden="true">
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
