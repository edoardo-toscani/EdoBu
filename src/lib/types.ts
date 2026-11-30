// The shapes of the data we read from Supabase (they match supabase/migrations/0001_init.sql).

export type CategoryType = 'income' | 'expense' | 'reimbursement' | 'transfer' | 'held'

/** Bigger group an expense belongs to (see 0003_spending_groups.sql) */
export type SpendGroup = 'needs' | 'fun' | 'fixed'

export type Category = {
  id: string
  name: string
  type: CategoryType
  color: string | null // chart colour slot "1"–"8" from DESIGN.md
  icon: string | null
  spend_group: SpendGroup | null // only for expense categories
}

export type Direction = 'in' | 'out'

export type Transaction = {
  id: string
  date: string // "YYYY-MM-DD"
  amount: number // always positive; `direction` says if it came in or went out
  direction: Direction
  description: string | null
  merchant: string | null
  category_id: string | null // null = Uncategorized
  note: string | null
  source: 'manual' | 'csv' | 'sync'
}

export type Rule = {
  id: string
  match_text: string // e.g. "Glovo": matched anywhere in the description, ignoring upper/lower case
  category_id: string
  priority: number
}

export type Month = {
  year: number
  month: number // 0 = January … 11 = December (like JavaScript dates)
}
