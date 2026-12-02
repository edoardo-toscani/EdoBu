// Plan -> Goals: each savings goal with its progress, what to put aside per month
// and whether I'm on track. Tap one for the detail: add or take out money, the
// history, edit, mark as done.
import { useState, type FormEvent } from 'react'
import { CheckCircleIcon } from '@heroicons/react/24/outline'
import { formatMoney, parseAmount } from '../lib/format'
import { maskPercent } from '../lib/privacy'
import { addContribution, deleteContribution, goalProgress, setGoalDone, type GoalProgress, type SavingsGoal } from '../lib/goals'
import type { Category, Transaction } from '../lib/types'
import ErrorText from './ErrorText'
import GoalForm from './GoalForm'
import Sheet from './Sheet'
import { SkeletonRows } from './Skeleton'
import { fieldClass, focusRing, haptic, primaryButton, rowButton, secondaryButton } from './ui'

type Props = {
  goals: SavingsGoal[] | null
  linked: Transaction[]
  categories: Category[]
  onChanged: (message: string) => void
  onOpen: (t: Transaction) => void
}

const monthYear = (d: Date) => d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
const fromMonth = (iso: string) => new Date(`${iso}T00:00:00`)

/** The one line under a goal: what to do, and how it's going */
function statusLine(goal: SavingsGoal, p: GoalProgress): { text: string; tone: 'good' | 'warn' | 'muted' } {
  if (goal.done) return { text: 'Done', tone: 'good' }
  switch (p.status) {
    case 'reached':
      return { text: 'Reached! 🎉', tone: 'good' }
    case 'late':
      return { text: `Past ${monthYear(fromMonth(goal.target_date!))} · ${formatMoney(p.remaining)} to go`, tone: 'warn' }
    case 'no-date':
      return {
        text: p.projected ? `At your pace: ${monthYear(p.projected)}` : `${formatMoney(p.remaining)} to go`,
        tone: 'muted',
      }
    case 'behind':
      return { text: `${formatMoney(p.perMonth!)}/month to make it · behind by ${formatMoney(-p.gap)}`, tone: 'warn' }
    case 'ahead':
      return { text: `${formatMoney(p.perMonth!)}/month · ahead by ${formatMoney(p.gap)}`, tone: 'good' }
    default:
      return { text: `${formatMoney(p.perMonth!)}/month · on track`, tone: 'good' }
  }
}

const toneClass = { good: 'text-positive', warn: 'text-[var(--color-cat-4)]', muted: 'text-muted' }

function GoalsCard({ goals, linked, categories, onChanged, onOpen }: Props) {
  const [editing, setEditing] = useState<SavingsGoal | 'new' | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = goals?.find((g) => g.id === openId) ?? null
  const active = (goals ?? []).filter((g) => !g.done)
  const finished = (goals ?? []).filter((g) => g.done)

  return (
    <section className="card flex flex-col gap-3 p-[18px]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Goals</h2>
          <p className="text-[13px] text-muted">Saving up for something, with or without a date</p>
        </div>
        <button onClick={() => setEditing('new')} className={secondaryButton}>
          New goal
        </button>
      </div>

      {!goals && <SkeletonRows count={2} />}
      {goals?.length === 0 && <p className="text-muted">No goals yet. Try a moving-out fund, a trip, or a new laptop.</p>}

      <ul className="flex flex-col gap-2.5">
        {[...active, ...finished].map((g) => {
          const p = goalProgress(g, linked)
          const line = statusLine(g, p)
          return (
            <li key={g.id}>
              <button onClick={() => setOpenId(g.id)} className={`press w-full rounded-[16px] bg-raised p-3.5 text-left ${focusRing} ${g.done ? 'opacity-60' : ''}`}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-[15px] font-semibold">{g.name}</span>
                  <span className="shrink-0 text-[13px] text-muted">
                    <span className="font-semibold text-fg">{formatMoney(p.saved)}</span> of {formatMoney(g.target)}
                  </span>
                </span>
                <span className="mt-2 block h-2.5 overflow-hidden rounded-full bg-canvas/60" aria-hidden="true">
                  <span
                    className="grow block h-full rounded-full"
                    style={{
                      width: `${Math.max(p.share * 100, 2)}%`,
                      background: p.status === 'reached' || g.done ? 'var(--color-positive)' : 'linear-gradient(90deg, #3c63e0, #8fb0ff)',
                    }}
                  />
                </span>
                <span className="mt-1.5 flex justify-between gap-3 text-[12px]">
                  <span className={toneClass[line.tone]}>{line.text}</span>
                  {g.target_date && !g.done && p.status !== 'reached' && (
                    <span className="shrink-0 text-muted">by {monthYear(fromMonth(g.target_date))}</span>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {open && (
        <GoalDetail
          goal={open}
          progress={goalProgress(open, linked)}
          onEdit={() => {
            setOpenId(null)
            setEditing(open)
          }}
          onOpen={(t) => {
            setOpenId(null)
            onOpen(t)
          }}
          onChanged={onChanged}
          onClose={() => setOpenId(null)}
        />
      )}

      {editing && (
        <Sheet title={editing === 'new' ? 'New goal' : 'Edit goal'} onClose={() => setEditing(null)}>
          <GoalForm
            goal={editing === 'new' ? null : editing}
            categories={categories}
            onDone={(message) => {
              setEditing(null)
              onChanged(message)
            }}
          />
        </Sheet>
      )}
    </section>
  )
}

type DetailProps = {
  goal: SavingsGoal
  progress: GoalProgress
  onEdit: () => void
  onOpen: (t: Transaction) => void
  onChanged: (message: string) => void
  onClose: () => void
}

function GoalDetail({ goal, progress: p, onEdit, onOpen, onChanged, onClose }: DetailProps) {
  const [mode, setMode] = useState<'add' | 'take' | null>(null)
  const [amountText, setAmountText] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const line = statusLine(goal, p)

  // Progress ring
  const r = 52
  const circumference = 2 * Math.PI * r

  async function saveMoney(event: FormEvent) {
    event.preventDefault()
    const amount = parseAmount(amountText)
    if (amount === null) return setError('Enter an amount above zero, like 50.')
    setBusy(true)
    const problem = await addContribution(goal.id, mode === 'take' ? -amount : amount, note.trim() || null)
    setBusy(false)
    if (problem) return setError(problem)
    haptic()
    setMode(null)
    setAmountText('')
    setNote('')
    onChanged(mode === 'take' ? `${formatMoney(amount)} taken out` : `${formatMoney(amount)} added`)
  }

  async function removeEntry(id: string) {
    const problem = await deleteContribution(id)
    if (problem) return setError(problem)
    onChanged('Removed')
  }

  async function toggleDone() {
    const problem = await setGoalDone(goal.id, !goal.done)
    if (problem) return setError(problem)
    haptic()
    onChanged(goal.done ? 'Goal reopened' : 'Goal marked as done')
    onClose()
  }

  return (
    <Sheet title={goal.name} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="hero-card flex items-center gap-5 p-5">
          <svg viewBox="0 0 120 120" className="size-28 shrink-0 -rotate-90" aria-hidden="true">
            <circle cx="60" cy="60" r={r} fill="none" stroke="rgb(255 255 255 / .1)" strokeWidth="10" />
            <circle
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={p.status === 'reached' ? 'var(--color-positive)' : '#8fb0ff'}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${p.share * circumference} ${circumference}`}
            />
          </svg>
          <div className="min-w-0">
            <p className="text-[13px] text-white/75">Saved</p>
            <p className="text-3xl font-bold tracking-tight">{formatMoney(p.saved)}</p>
            <p className="text-[13px] text-white/75">
              {maskPercent(`${Math.round(p.share * 100)}%`)} of {formatMoney(goal.target)}
            </p>
          </div>
        </div>

        <p className={`text-[15px] font-medium ${toneClass[line.tone]}`}>{line.text}</p>

        <dl className="grid grid-cols-2 gap-2.5">
          <Fact label="Still to go" value={formatMoney(p.remaining)} />
          <Fact label="By" value={goal.target_date ? monthYear(fromMonth(goal.target_date)) : 'No date'} />
          {p.perMonth !== null && p.remaining > 0 && <Fact label="Put aside per month" value={formatMoney(p.perMonth)} />}
          {p.pacePerMonth !== null && <Fact label="Your pace" value={`${formatMoney(Math.max(0, p.pacePerMonth))}/mo`} />}
        </dl>

        {/* Add or take out money by hand */}
        {mode ? (
          <form onSubmit={saveMoney} className="flex flex-col gap-3 rounded-[16px] border border-line p-3.5">
            <p className="text-sm font-semibold">{mode === 'add' ? 'Add money' : 'Take money out'}</p>
            <input inputMode="decimal" autoFocus placeholder="50" value={amountText} onChange={(e) => setAmountText(e.target.value)} className={fieldClass} aria-label="Amount" />
            <input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} className={fieldClass} aria-label="Note" />
            {error && <ErrorText>{error}</ErrorText>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setMode(null)} className={secondaryButton}>
                Cancel
              </button>
              <button type="submit" disabled={busy} className={primaryButton}>
                {busy ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        ) : (
          !goal.done && (
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setMode('add')} className={primaryButton}>
                Add money
              </button>
              <button onClick={() => setMode('take')} className={`${secondaryButton} py-3.5!`}>
                Take out
              </button>
            </div>
          )
        )}

        {/* History: linked savings payments and money added by hand */}
        <div>
          <h3 className="mb-1 text-sm font-semibold">History</h3>
          {goal.starting_amount > 0 && (
            <p className="flex justify-between py-1.5 text-[13px] text-muted">
              <span>Already saved at the start</span>
              <span className="money">{formatMoney(goal.starting_amount)}</span>
            </p>
          )}
          {p.history.length === 0 && (
            <p className="text-[13px] text-muted">
              Nothing yet. {goal.category_id ? 'Payments you sort into the savings category will show up here.' : 'Add money above.'}
            </p>
          )}
          <ul className="divide-y divide-line">
            {p.history.map((h) => (
              <li key={h.key} className="flex items-center gap-3">
                <button
                  onClick={() => h.transaction && onOpen(h.transaction)}
                  disabled={!h.transaction}
                  className={`${rowButton} min-w-0 flex-1 disabled:cursor-default`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px]">{h.label}</span>
                    <span className="block text-[12px] text-muted">
                      {new Date(`${h.date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      {h.contributionId ? ' · by hand' : ''}
                    </span>
                  </span>
                  <span className={`money text-[14px] font-semibold ${h.amount > 0 ? 'text-positive' : ''}`}>
                    {formatMoney(Math.abs(h.amount), h.amount > 0 ? '+' : '−')}
                  </span>
                </button>
                {h.contributionId && (
                  <button onClick={() => removeEntry(h.contributionId!)} className={`press rounded-lg px-2 py-1 text-[12px] text-danger ${focusRing}`}>
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>

        {error && !mode && <ErrorText>{error}</ErrorText>}

        <div className="flex flex-wrap justify-center gap-2 border-t border-line pt-3">
          <button onClick={onEdit} className={secondaryButton}>
            Edit goal
          </button>
          {(p.status === 'reached' || goal.done) && (
            <button onClick={toggleDone} className={`${secondaryButton} inline-flex items-center gap-1.5`}>
              <CheckCircleIcon className="size-4" aria-hidden="true" />
              {goal.done ? 'Reopen' : 'Mark as done'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[14px] bg-raised px-3 py-2.5">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="text-[15px] font-semibold">{value}</dd>
    </div>
  )
}

export default GoalsCard
