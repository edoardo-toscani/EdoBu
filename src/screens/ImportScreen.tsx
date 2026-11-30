// Import from N26: choose CSV files -> preview (fix categories, duplicates skipped) -> save.
import { useState, type ChangeEvent } from 'react'
import ErrorText from '../components/ErrorText'
import { focusRing, primaryButton } from '../components/ui'
import { TYPE_LABELS, categoriesFor, categoryColour } from '../lib/categories'
import { loadMemory, sortAll, type SortReason } from '../lib/autoSort'
import { dayLabel, formatTransactionAmount } from '../lib/format'
import { findExisting, saveImport } from '../lib/importer'
import { readN26File, type ImportRow } from '../lib/n26'
import { loadRules } from '../lib/rules'
import type { Category, CategoryType } from '../lib/types'

type Props = { categories: Category[]; onImported: (message: string) => void }

type PreviewRow = { row: ImportRow; categoryId: string | null; reason: SortReason; duplicate: boolean }

const REASON_LABELS: Record<SortReason, string> = {
  file: 'from file',
  rule: 'by rule',
  memory: 'remembered',
  none: '',
}

const TYPES = Object.keys(TYPE_LABELS) as CategoryType[]

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

function ImportScreen({ categories, onImported }: Props) {
  const [preview, setPreview] = useState<PreviewRow[] | null>(null)
  const [onlyUncategorized, setOnlyUncategorized] = useState(false)
  const [busy, setBusy] = useState<'' | 'reading' | 'saving'>('')
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ imported: number; uncategorized: number } | null>(null)

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = '' // so choosing the same file again still works
    if (files.length === 0) return
    setBusy('reading')
    setError('')
    setDone(null)
    try {
      // Read every file; the same transaction in two files counts once
      const byHash = new Map<string, ImportRow>()
      for (const file of files) {
        for (const row of await readN26File(await file.text(), file.name)) byHash.set(row.importHash, row)
      }
      const rows = [...byHash.values()].sort((a, b) => b.date.localeCompare(a.date))
      const [rules, memory, existing] = await Promise.all([
        loadRules(),
        loadMemory(),
        findExisting(rows.map((r) => r.importHash)),
      ])
      const sorted = sortAll(rows, categories, rules, memory)
      setPreview(rows.map((row, i) => ({ row, ...sorted[i], duplicate: existing.has(row.importHash) })))
      setOnlyUncategorized(false)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy('')
  }

  function setCategory(index: number, categoryId: string) {
    setPreview((rows) =>
      rows!.map((r, i) => (i === index ? { ...r, categoryId: categoryId || null, reason: categoryId ? r.reason : 'none' } : r)),
    )
  }

  async function handleSave() {
    if (!preview) return
    const toSave = preview.filter((p) => !p.duplicate)
    setBusy('saving')
    setError('')
    try {
      await saveImport(toSave)
      const uncategorized = toSave.filter((p) => !p.categoryId).length
      setDone({ imported: toSave.length, uncategorized })
      setPreview(null)
      onImported(`Imported ${plural(toSave.length, 'transaction')}`)
    } catch (e) {
      setError(`Couldn't import: ${(e as Error).message}. Nothing was lost; try again.`)
    }
    setBusy('')
  }

  // --- Step 1: choose files ---------------------------------------------------
  if (!preview) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-2xl font-semibold">Import from N26</h1>

        {done && (
          <div role="status" className="flex flex-col gap-2 border-b border-grid pb-5">
            <p className="text-lg font-semibold">Imported {plural(done.imported, 'transaction')}.</p>
            {done.uncategorized > 0 ? (
              <p className="text-pencil">
                {plural(done.uncategorized, 'is', 'are')} Uncategorized. Find them in{' '}
                <a href="#/transactions" className={`rounded text-ink underline underline-offset-4 ${focusRing}`}>
                  Transactions
                </a>{' '}
                with the category filter set to Uncategorized.
              </p>
            ) : (
              <p className="text-pencil">Everything was sorted.</p>
            )}
          </div>
        )}

        <label
          className={`squared flex cursor-pointer flex-col items-center gap-3 rounded-lg border border-grid px-5 py-10 text-center focus-within:ring-2 focus-within:ring-ink/40`}
        >
          <span className="text-lg font-semibold text-ink">{busy === 'reading' ? 'Reading…' : 'Choose N26 CSV files'}</span>
          <span className="text-pencil">You can pick several at once. Transactions already imported are skipped.</span>
          <input type="file" accept=".csv,text/csv" multiple onChange={handleFiles} disabled={!!busy} className="sr-only" />
        </label>

        {error && <ErrorText>{error}</ErrorText>}

        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">How to get the file</h2>
          <ol className="list-decimal space-y-1 pl-5 text-pencil">
            <li>On a computer, log in at app.n26.com.</li>
            <li>Open Downloads and find CSV export.</li>
            <li>Pick the dates and download the CSV.</li>
          </ol>
        </section>
      </div>
    )
  }

  // --- Step 2: preview ---------------------------------------------------------
  const fresh = preview.filter((p) => !p.duplicate)
  const duplicates = preview.length - fresh.length
  const sortedCount = fresh.filter((p) => p.categoryId).length
  const uncategorized = fresh.length - sortedCount
  const first = preview.at(-1)!.row.date
  const last = preview[0].row.date
  const visible = preview
    .map((p, index) => ({ ...p, index }))
    .filter((p) => !p.duplicate && (!onlyUncategorized || !p.categoryId))

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-2xl font-semibold">Check before importing</h1>
        <button
          onClick={() => setPreview(null)}
          disabled={!!busy}
          className={`shrink-0 rounded text-ink underline-offset-4 hover:underline ${focusRing}`}
        >
          Other files
        </button>
      </div>

      <section className="squared rounded-lg border border-grid px-5 py-5" aria-live="polite">
        <p className="text-lg font-semibold text-ink">{plural(fresh.length, 'new transaction')}</p>
        <p className="mt-1 text-pencil">
          {dayLabel(first)} – {dayLabel(last)}
        </p>
        <ul className="mt-3 space-y-0.5 text-[13px] text-pencil">
          <li>{sortedCount} sorted automatically</li>
          <li>{uncategorized} Uncategorized</li>
          {duplicates > 0 && <li>{plural(duplicates, 'already imported', 'already imported')}, skipped</li>}
        </ul>
      </section>

      {fresh.length > 0 && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={onlyUncategorized}
            onChange={(e) => setOnlyUncategorized(e.target.checked)}
            className="size-4 accent-(--color-ink)"
          />
          Show only Uncategorized
        </label>
      )}

      {error && <ErrorText>{error}</ErrorText>}

      <ul className="flex flex-col">
        {visible.map((p) => {
          const options = categoriesFor(p.row.direction, categories)
          const category = categories.find((c) => c.id === p.categoryId)
          return (
            <li key={p.row.importHash} className="flex flex-col gap-2 border-b border-grid py-3">
              <div className="flex items-start gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{p.row.merchant || p.row.description}</span>
                  <span className="block text-[13px] text-pencil">
                    {dayLabel(p.row.date)}
                    {REASON_LABELS[p.reason] && ` · ${REASON_LABELS[p.reason]}`}
                  </span>
                </span>
                <span className="money shrink-0 font-semibold">{formatTransactionAmount(p.row.amount, p.row.direction)}</span>
              </div>
              <label className="flex items-center gap-2">
                <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: categoryColour(category) }} aria-hidden="true" />
                <span className="sr-only">Category for {p.row.merchant}</span>
                <select
                  value={p.categoryId ?? ''}
                  onChange={(e) => setCategory(p.index, e.target.value)}
                  className={`w-full rounded-md border border-grid bg-paper px-2 py-1.5 text-sm text-graphite ${focusRing}`}
                >
                  <option value="">Uncategorized</option>
                  {TYPES.map((type) => {
                    const list = options.filter((c) => c.type === type)
                    return list.length === 0 ? null : (
                      <optgroup key={type} label={TYPE_LABELS[type]}>
                        {list.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    )
                  })}
                </select>
              </label>
            </li>
          )
        })}
      </ul>

      {fresh.length === 0 && (
        <p className="squared rounded-lg border border-grid px-5 py-8 text-pencil">
          Everything in this file is already imported. Nothing to add.
        </p>
      )}

      {/* Pinned above the bottom navigation */}
      {fresh.length > 0 && (
        <div className="sticky bottom-20 bg-paper py-3">
          <button onClick={handleSave} disabled={!!busy} className={primaryButton}>
            {busy === 'saving' ? 'Importing…' : `Import ${plural(fresh.length, 'transaction')}`}
          </button>
        </div>
      )}
    </div>
  )
}

export default ImportScreen
