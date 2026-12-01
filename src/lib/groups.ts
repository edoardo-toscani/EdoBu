// Spending groups I define myself (e.g. "Food out"), each holding some expense categories.
import { supabase } from './supabase'
import type { Category, Group } from './types'

/** Starting groups (agreed with Edoardo, Dec 2026) and the categories in them. */
const STARTING_GROUPS: { name: string; color: string; categories: string[] }[] = [
  { name: 'Essentials', color: '1', categories: ['Groceries', 'Transport', 'Rent', 'Personal care'] },
  { name: 'Health & fitness', color: '3', categories: ['Health', 'Sport'] },
  { name: 'Leisure', color: '2', categories: ['Gaming', 'Going out & fun', 'Shopping'] },
  { name: 'Food out', color: '4', categories: ['Food delivery', 'Eating out'] },
  { name: 'Subscriptions', color: '7', categories: ['Subscriptions'] },
  { name: 'Travel', color: '6', categories: ['Travel'] },
  { name: 'Shared & social', color: '5', categories: ['Shared with girlfriend', 'Friends (paid back)', 'Gifts'] },
]

export async function fetchGroups(): Promise<Group[]> {
  const { data, error } = await supabase
    .from('spend_groups')
    .select('id, name, color, position')
    .order('position')
    .order('name')
  if (error) throw new Error(error.message)
  return data as Group[]
}

/** Called once for a new account, right after the starting categories are created. */
export async function seedStartingGroups(categories: Category[]): Promise<void> {
  const rows = STARTING_GROUPS.map((g, i) => ({ name: g.name, color: g.color, position: i + 1 }))
  const { error } = await supabase.from('spend_groups').upsert(rows, { onConflict: 'user_id,name', ignoreDuplicates: true })
  if (error) throw new Error(error.message)

  const groupId = new Map((await fetchGroups()).map((g) => [g.name, g.id]))
  for (const g of STARTING_GROUPS) {
    const ids = categories.filter((c) => c.type === 'expense' && g.categories.includes(c.name)).map((c) => c.id)
    if (ids.length === 0) continue
    const { error } = await supabase.from('categories').update({ group_id: groupId.get(g.name) }).in('id', ids)
    if (error) throw new Error(error.message)
  }
}

export type GroupFields = { name: string; color: string }

/** Saves a new group (id null, goes to the end of the list) or changes one. Returns an error sentence, or ''. */
export async function saveGroup(id: string | null, fields: GroupFields, groups: Group[]): Promise<string> {
  const position = Math.max(0, ...groups.map((g) => g.position)) + 1
  const { error } = id
    ? await supabase.from('spend_groups').update(fields).eq('id', id)
    : await supabase.from('spend_groups').insert({ ...fields, position })
  if (!error) return ''
  if (error.code === '23505') return `You already have a group called "${fields.name}". Pick another name.`
  return `${error.message}. Check your connection and try again.`
}

export async function deleteGroup(id: string): Promise<string> {
  const { error } = await supabase.from('spend_groups').delete().eq('id', id)
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** The 8 group hues from DESIGN.md (stored as slot numbers "1"–"8"). */
export const COLOUR_SLOTS = ['1', '2', '3', '4', '5', '6', '7', '8']

/** CSS colour for a group (grey when there's none). */
export function groupColour(group: Group | undefined): string {
  return group?.color ? `var(--color-cat-${group.color})` : 'var(--color-cat-none)'
}
