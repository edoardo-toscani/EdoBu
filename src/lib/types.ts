// The shapes of the data we read from Supabase (they match supabase/migrations/0001_init.sql).

export type CategoryType = 'income' | 'expense' | 'reimbursement' | 'transfer' | 'held'

/** A group of expense categories I define myself, e.g. "Food out" (see 0004_editable_groups.sql) */
export type Group = {
  id: string
  name: string
  color: string | null // chart colour slot "1"–"8" from DESIGN.md
  position: number // order in lists
}

export type Category = {
  id: string
  name: string
  type: CategoryType
  color: string | null // chart colour slot "1"–"8" from DESIGN.md
  icon: string | null
  group_id: string | null // only expense categories have a group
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
  splits: Split[] // empty unless the transaction is split across categories
  paid_back: number // money out: how much of it someone paid back (see 0014_paybacks.sql)
  paying_back: number // money in: how much of it is a payback linked to payments
}

/** One part of a split transaction, e.g. €30 of an Amazon order -> Gifts (see 0005_splits.sql) */
export type Split = {
  id: string
  category_id: string | null // null = this part isn't sorted yet
  amount: number
  note: string | null
}

export type Rule = {
  id: string
  match_text: string // e.g. "Glovo": matched anywhere in the description, ignoring upper/lower case
  category_id: string
  priority: number
}

/** A monthly limit for one group or one category (see 0006_budgets_and_goal.sql) */
export type Budget = {
  id: string
  group_id: string | null
  category_id: string | null
  amount: number // per month
}

export type Month = {
  year: number
  month: number // 0 = January … 11 = December (like JavaScript dates)
}
