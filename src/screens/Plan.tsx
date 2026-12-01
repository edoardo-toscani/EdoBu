// Plan tab: the savings goal, expected income, monthly limits per group or
// category with this month's progress, and subscriptions found automatically.
import { useCallback, useState, type FormEvent } from 'react'
import BudgetForm from '../components/BudgetForm'
import BudgetRows from '../components/BudgetRows'
import ErrorText from '../components/ErrorText'
import ExpectedIncomeCard from '../components/ExpectedIncomeCard'
import ExpectedIncomeForm from '../components/ExpectedIncomeForm'
import GoalsCard from '../components/GoalsCard'
import ScreenHeader from '../components/ScreenHeader'
import SubscriptionsCard from '../components/SubscriptionsCard'
import Sheet from '../components/Sheet'
import { SkeletonRows } from '../components/Skeleton'
import { fieldClass, haptic, secondaryButton } from '../components/ui'
import { budgetStatuses, saveSavingsGoal, spendingEntries, useBudgets } from '../lib/budgets'
import { useMonthTransactions } from '../lib/data'
import { useExpectedIncome, type ExpectedIncome } from '../lib/expectedIncome'
import { useGoals } from '../lib/goals'
import { currentMonth, monthLabel } from '../lib/format'
import type { Budget, Category, Group, Transaction } from '../lib/types'

type Props = {
  categories: Category[]
  groups: Group[]
  version: number
  onChanged: (message: string) => void
  onOpen: (t: Transaction) => void // open a transaction (from a subscription's payments)
}

/** "Save __% of income": empty = no goal. */
function SavingsGoalForm({ goal, onChanged }: { goal: number | null; onChanged: (message: string) => void }) {
  const [goalText, setGoalText] = useState(goal ? String(Math.round(goal * 100)) : '')
  const [goalError, setGoalError] = useState('')

  async function saveGoal(event: FormEvent) {
    event.preventDefault()
    const text = goalText.trim()
    const percent = text === '' ? null : Number(text.replace(',', '.'))
    if (percent !== null && (!Number.isFinite(percent) || percent <= 0 || percent > 100)) {
      return setGoalError('Enter a percentage between 1 and 100, like 20. Leave it empty for no goal.')
    }
    setGoalError('')
    const problem = await saveSavingsGoal(percent)
    if (problem) return setGoalError(problem)
    haptic()
    onChanged(percent === null ? 'Goal removed' : 'Saved')
  }

  return (
    <form onSubmit={saveGoal} className="card flex flex-col gap-3 p-[18px]">
      <div>
        <h2 className="text-base font-semibold">Savings rate</h2>
        <p className="text-[13px] text-muted">How much of my income I want to keep each month. Home shows if I'm on track.</p>
      </div>
      <div className="flex items-center gap-3">
        <label className="flex flex-1 items-center gap-2 whitespace-nowrap">
          <span className="text-muted">Save</span>
          <input
            inputMode="decimal"
            value={goalText}
            onChange={(e) => setGoalText(e.target.value)}
            placeholder="20"
            aria-label="Savings goal in percent"
            className={`${fieldClass} w-16! px-2! text-center font-semibold`}
          />
          <span className="text-muted">% of income</span>
        </label>
        <button type="submit" className={secondaryButton}>
          Save
        </button>
      </div>
      {goalError && <ErrorText>{goalError}</ErrorText>}
    </form>
  )
}

function Plan({ categories, groups, version, onChanged, onOpen }: Props) {
  const { budgets, goal, error } = useBudgets(version)
  const month = currentMonth()
  const { rows } = useMonthTransactions(month, version)
  const [editing, setEditing] = useState<Budget | 'new' | null>(null)
  const close = useCallback(() => setEditing(null), [])
  const { entries } = useExpectedIncome(version)
  const { goals, linked } = useGoals(version)
  const [editingIncome, setEditingIncome] = useState<ExpectedIncome | 'new' | null>(null)
  const closeIncome = useCallback(() => setEditingIncome(null), [])

  const statuses =
    budgets && rows ? budgetStatuses(budgets, spendingEntries(rows, categories), categories, groups) : null

  return (
    <div className="flex flex-col gap-[14px]">
      <ScreenHeader title="Plan" />

      {error && <ErrorText>Couldn't load budgets: {error}. Check your connection and reload the page.</ErrorText>}

      {/* Saving up for things */}
      <GoalsCard goals={goals} linked={linked} categories={categories} onChanged={onChanged} onOpen={onOpen} />

      {/* Savings rate goal (shown once loaded, so it starts from the saved value) */}
      {budgets && <SavingsGoalForm key={goal ?? 'none'} goal={goal} onChanged={onChanged} />}

      {/* Money I know is coming (parents, salary) */}
      <ExpectedIncomeCard entries={entries} monthRows={rows} onAdd={() => setEditingIncome('new')} onEdit={setEditingIncome} />

      {/* Budgets */}
      <section className="card flex flex-col gap-3 p-[18px]">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Monthly budgets</h2>
            <p className="text-[13px] text-muted">Progress for {monthLabel(month)}</p>
          </div>
          <button onClick={() => setEditing('new')} className={secondaryButton}>
            New budget
          </button>
        </div>
        {!statuses && !error && <SkeletonRows count={3} />}
        {statuses && statuses.length === 0 && (
          <p className="text-muted">No budgets yet. Add one for a group like Food out, or a single category.</p>
        )}
        {statuses && statuses.length > 0 && <BudgetRows statuses={statuses} onSelect={(s) => setEditing(s.budget)} />}
      </section>

      {/* Subscriptions, found automatically */}
      <SubscriptionsCard categories={categories} version={version} onOpen={onOpen} onChanged={onChanged} />

      {editingIncome && (
        <Sheet title={editingIncome === 'new' ? 'Expected income' : 'Edit expected income'} onClose={closeIncome}>
          <ExpectedIncomeForm
            entry={editingIncome === 'new' ? null : editingIncome}
            categories={categories}
            onDone={(message) => {
              setEditingIncome(null)
              onChanged(message)
            }}
          />
        </Sheet>
      )}

      {editing && budgets && (
        <Sheet title={editing === 'new' ? 'New budget' : 'Edit budget'} onClose={close}>
          <BudgetForm
            budget={editing === 'new' ? null : editing}
            budgets={budgets}
            categories={categories}
            groups={groups}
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

export default Plan
