// Checking which rows are already in the database, and saving new ones.
import type { ImportRow } from './n26'
import { supabase } from './supabase'

/** Fingerprints (import hashes) I've already imported, out of the given ones. */
export async function findExisting(hashes: string[]): Promise<Set<string>> {
  const existing = new Set<string>()
  // Ask in batches of 100, so the request stays a reasonable size
  for (let i = 0; i < hashes.length; i += 100) {
    const { data, error } = await supabase
      .from('transactions')
      .select('import_hash')
      .in('import_hash', hashes.slice(i, i + 100))
    if (error) throw new Error(error.message)
    for (const row of data) existing.add(row.import_hash as string)
  }
  return existing
}

/** Saves new rows. If one somehow exists already, it's skipped, never doubled. */
export async function saveImport(rows: { row: ImportRow; categoryId: string | null }[]): Promise<void> {
  const records = rows.map(({ row, categoryId }) => ({
    date: row.date,
    amount: row.amount,
    direction: row.direction,
    merchant: row.merchant || null,
    description: row.description || null,
    category_id: categoryId,
    source: 'csv',
    import_hash: row.importHash,
  }))
  for (let i = 0; i < records.length; i += 200) {
    const { error } = await supabase
      .from('transactions')
      .upsert(records.slice(i, i + 200), { onConflict: 'user_id,import_hash', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
  }
}
