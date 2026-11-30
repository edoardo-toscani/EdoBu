// Home: what's left this month, plus my latest transactions.
// The full dashboard (charts, comparison with last month) comes in milestone 6.
import TransactionList from '../components/TransactionList'
import { monthTotals, useMonthTransactions, useRecentTransactions } from '../lib/data'
import { currentMonth, formatMoney, formatSigned, monthLabel } from '../lib/format'
import type { Category, Transaction } from '../lib/types'

type Props = { categories: Category[]; version: number; onEdit: (t: Transaction) => void }

function Home({ categories, version, onEdit }: Props) {
  const month = currentMonth()
  const thisMonth = useMonthTransactions(month, version)
  const recent = useRecentTransactions(5, version)
  const totals = monthTotals(thisMonth.rows ?? [], categories)
  const overspent = totals.left < 0
  const error = thisMonth.error || recent.error

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold">{monthLabel(month)}</h1>

      {/* The one bold moment: the big number on the squared grid */}
      <section className="squared rounded-lg border border-grid px-5 py-8" aria-live="polite">
        <p className={`money text-[56px] leading-none font-semibold ${overspent ? 'text-margin-red' : 'text-ink'}`}>
          {formatSigned(totals.left)}
        </p>
        {overspent ? (
          <p className="mt-2 flex items-center gap-1 font-semibold text-margin-red">
            <span aria-hidden="true">⚠</span> Overspent this month
          </p>
        ) : (
          <p className="mt-2 text-pencil">left this month</p>
        )}
        <p className="money mt-4 text-[13px] text-pencil">
          in {formatMoney(totals.moneyIn)} · out {formatMoney(totals.moneyOut)}
        </p>
      </section>

      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-margin-red">
          <span aria-hidden="true">⚠</span>
          Couldn't load transactions: {error}. Check your connection and reload the page.
        </p>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Recent</h2>
          {recent.rows && recent.rows.length > 0 && (
            <a href="#/transactions" className="rounded text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink/40">
              See all
            </a>
          )}
        </div>
        {recent.rows && recent.rows.length === 0 && (
          <p className="squared rounded-lg border border-grid px-5 py-8 text-pencil">
            No transactions yet. Tap <span className="font-semibold text-ink">+ Add</span> to add your first one.
          </p>
        )}
        {recent.rows && recent.rows.length > 0 && (
          <TransactionList rows={recent.rows} categories={categories} onEdit={onEdit} />
        )}
      </section>
    </div>
  )
}

export default Home
