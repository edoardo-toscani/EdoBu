// Reading an N26 CSV export (downloaded from app.n26.com) into transactions.
import { parseCsv } from './csv'
import type { Direction } from './types'

export type ImportRow = {
  date: string // "YYYY-MM-DD"
  amount: number // positive
  direction: Direction
  merchant: string // N26 "Partner Name", e.g. "Glovo" or a person's name
  description: string // partner + payment reference: what rules look at
  fileCategory: string // optional "Category" column (my own labels), or ''
  importHash: string // fingerprint, so the same transaction is never imported twice
}

const REQUIRED = ['Booking Date', 'Partner Name', 'Amount (EUR)']

/** Reads one N26 export. Throws an Error with a plain sentence if the file isn't one. */
export async function readN26File(text: string, fileName: string): Promise<ImportRow[]> {
  const records = parseCsv(text)
  if (records.length === 0) throw new Error(`${fileName} is empty.`)
  const missing = REQUIRED.filter((col) => !(col in records[0]))
  if (missing.length > 0) {
    throw new Error(
      `${fileName} doesn't look like an N26 export (missing: ${missing.join(', ')}). Download the CSV from app.n26.com.`,
    )
  }

  // Same day + amount + partner + reference can genuinely happen twice (two
  // identical train tickets). Counting repeats keeps their fingerprints different.
  const seen = new Map<string, number>()
  const rows: ImportRow[] = []

  for (const [index, r] of records.entries()) {
    const line = index + 2 // +1 for the header, +1 because people count from 1
    const date = r['Booking Date']
    const signed = Number(r['Amount (EUR)'])
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`${fileName}, line ${line}: "${date}" isn't a date.`)
    if (!Number.isFinite(signed) || signed === 0) {
      throw new Error(`${fileName}, line ${line}: "${r['Amount (EUR)']}" isn't an amount.`)
    }

    const merchant = r['Partner Name'] ?? ''
    const reference = r['Payment Reference'] ?? ''
    const identity = [date, signed.toFixed(2), merchant, reference, r['Type'] ?? ''].join('|')
    const repeat = seen.get(identity) ?? 0
    seen.set(identity, repeat + 1)

    rows.push({
      date,
      amount: Math.abs(signed),
      direction: signed < 0 ? 'out' : 'in',
      merchant,
      description: reference ? `${merchant} — ${reference}` : merchant,
      fileCategory: r['Category'] ?? '',
      importHash: await sha256(`n26|${identity}|${repeat}`),
    })
  }
  return rows
}

/** A short, fixed-length fingerprint of a piece of text (same text -> same fingerprint). */
export async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}
