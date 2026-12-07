// EdoBu's bank robot (a Supabase Edge Function, runs on Supabase's server).
//
// The ONLY code that uses the Enable Banking private key. The key lives in
// Supabase's secret storage (ENABLE_BANKING_PRIVATE_KEY, ENABLE_BANKING_APP_ID);
// it never reaches the app, the browser or the repo.
//
// What it can do, all READ-ONLY (it never asks for payment access):
//   start      -> a link to N26 where I approve read access
//   finish     -> after N26 sends me back: turn the one-time code into a connection
//   fetch      -> my booked transactions since a date, plus my balance
//   disconnect -> end the connection at Enable Banking
//   test-push  -> send a test notification to my devices
//   cron       -> (the scheduler only, 3x a day) sync N26, sort new payments with my
//                 rules and memory, and send at most ONE notification combining what's
//                 new: payments, budget warnings, bank access ending, month in review
//
// Every request must come from my logged-in EdoBu session, except "cron", which must
// carry the scheduler's password from Supabase Vault; anything else is refused.
// Deployed by pasting this file in Supabase -> Edge Functions -> "bank".

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'
import webpush from 'npm:web-push@3.6.7'

const API = 'https://api.enablebanking.com'
const BANK = { name: 'N26', country: 'IT' }
const REDIRECT_URL = 'https://edo-bu.vercel.app/' // must match the app registered at Enable Banking
const ALLOWED_ORIGINS = ['https://edo-bu.vercel.app', 'http://localhost:5173']
const MAX_CONSENT_DAYS = 180
const APPROVE_WITHIN_MINUTES = 30
// Push notifications: the public half of the key pair (not secret; the app has it too).
// The private half is the VAPID_PRIVATE_KEY secret in Supabase.
const VAPID_PUBLIC_KEY = 'BDVACV0VwYpnp8GqqQ0p55VWqZzQOOOHeDg0rhCNg70CqeGkvkInvNxJmUg81M1UkELrwG-WuiNRvlFOSCkJUyw'
const APP_URL = 'https://edo-bu.vercel.app/'

/** A problem worth showing to me in the app (never contains secrets). `status` = Enable Banking's HTTP status, if any. */
class Problem extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
  }
}

/** Push services browsers use; the server only ever sends to these (never to any other address). */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/]
function isPushAddress(endpoint: string): boolean {
  try {
    const url = new URL(endpoint)
    return url.protocol === 'https:' && PUSH_HOSTS.some((host) => host.test(url.hostname))
  } catch {
    return false
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? ''
  const cors = {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' })

  // No login and no scheduler password: refuse straight away, without doing any work
  if (!req.headers.get('authorization') && !req.headers.get('x-cron-secret')) return reply(401, { error: 'Please log in to EdoBu again.' })

  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } })
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>

    // The scheduler: proves itself with the password from Vault (checked by the database)
    if (body.action === 'cron') {
      const candidate = req.headers.get('x-cron-secret') ?? ''
      const { data: ok } = candidate ? await db.rpc('cron_secret_matches', { candidate }) : { data: false }
      if (ok !== true) return reply(401, { error: 'Not allowed.' })
      return reply(200, await runSchedule(db, String(body.slot ?? 'midday')))
    }

    // Who's asking? Only a valid, logged-in EdoBu session gets through.
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } }
    const user = auth.user
    if (!user) return reply(401, { error: 'Please log in to EdoBu again.' })
    // N26 allows more requests when I'm actively using the app, so say it's me
    const psu = {
      ip: (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim(),
      agent: req.headers.get('user-agent') ?? '',
    }

    switch (body.action) {
      case 'start':
        return reply(200, await start(db, user.id))
      case 'finish':
        return reply(200, await finish(db, user.id, String(body.code ?? ''), String(body.state ?? '')))
      case 'fetch':
        return reply(200, await fetchTransactions(db, user.id, String(body.date_from ?? ''), psu))
      case 'disconnect':
        return reply(200, await disconnect(db, user.id))
      case 'test-push':
        return reply(200, { sent: await pushTo(db, user.id, { title: 'EdoBu notifications are on ✓', body: 'You’ll hear from EdoBu at most 3 times a day, only when something’s new.', url: APP_URL }) })
      default:
        return reply(400, { error: 'Unknown action.' })
    }
  } catch (e) {
    if (e instanceof Problem) return reply(400, { error: e.message })
    console.error('bank function error:', e instanceof Error ? e.message : 'unknown')
    return reply(500, { error: 'Something went wrong on the server. Try again in a minute.' })
  }
})

// The database client without a generated schema (rows come back loosely typed)
// deno-lint-ignore no-explicit-any
type Db = SupabaseClient<any, 'public', any>

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** Starts the approval at N26: returns the link to send me to. */
async function start(db: Db, userId: string) {
  // How long N26 lets the permission last (we take the most, up to 180 days)
  const { aspsps } = await eb('GET', `/aspsps?country=${BANK.country}&psu_type=personal`)
  const bank = (aspsps as { name: string; maximum_consent_validity?: number }[]).find((a) => a.name === BANK.name)
  if (!bank) throw new Problem(`Enable Banking doesn't list ${BANK.name} (${BANK.country}) right now. Try again later.`)
  const seconds = Math.min(bank.maximum_consent_validity ?? 90 * 86400, MAX_CONSENT_DAYS * 86400) - 600
  const validUntil = new Date(Date.now() + seconds * 1000).toISOString()

  // A fresh one-time code, so only the approval I started can complete
  const state = crypto.randomUUID()
  await db.from('bank_connections').delete().eq('user_id', userId).eq('status', 'pending')
  const { error } = await db
    .from('bank_connections')
    .insert({ user_id: userId, bank: BANK.name, country: BANK.country, status: 'pending', auth_state: state, auth_started_at: new Date().toISOString() })
  if (error) throw new Error(error.message)

  const auth = await eb('POST', '/auth', {
    access: { valid_until: validUntil },
    aspsp: BANK,
    state,
    redirect_url: REDIRECT_URL,
    psu_type: 'personal',
  })
  return { url: auth.url as string }
}

/** N26 sent me back with a one-time code: check it's mine and recent, then connect. */
async function finish(db: Db, userId: string, code: string, state: string) {
  if (!code || !state) throw new Problem('The link from N26 is incomplete. Start again from EdoBu.')
  const { data: pending } = await db
    .from('bank_connections')
    .select('id, auth_started_at')
    .eq('user_id', userId)
    .eq('status', 'pending')
    .eq('auth_state', state)
    .maybeSingle()
  if (!pending) throw new Problem("This approval doesn't match one started from EdoBu. Start again from the Bank screen.")
  const age = Date.now() - new Date(pending.auth_started_at as string).getTime()
  if (age > APPROVE_WITHIN_MINUTES * 60_000) throw new Problem('The approval took too long. Start again from the Bank screen.')

  const session = await eb('POST', '/sessions', { code })
  const accounts = ((session.accounts ?? []) as { uid: string }[]).map((a) => a.uid).filter(Boolean)
  if (accounts.length === 0) throw new Problem('N26 shared no accounts. Start again and make sure to allow your account.')

  // A new connection replaces any old one
  const { data: old } = await db.from('bank_connections').select('id, session_id').eq('user_id', userId).eq('status', 'active')
  for (const row of old ?? []) {
    if (row.session_id) await eb('DELETE', `/sessions/${row.session_id}`).catch(() => {})
    await db.from('bank_connections').update({ status: 'revoked', session_id: null }).eq('id', row.id)
  }

  const { error } = await db
    .from('bank_connections')
    .update({
      status: 'active',
      session_id: session.session_id,
      account_uids: accounts,
      valid_until: session.access?.valid_until ?? null,
      auth_state: null,
    })
    .eq('id', pending.id)
  if (error) throw new Error(error.message)
  return { accounts: accounts.length, valid_until: session.access?.valid_until ?? null }
}

/** My booked transactions since `dateFrom` (all linked accounts) and the current balance. */
async function fetchTransactions(db: Db, userId: string, dateFrom: string, psu: { ip: string; agent: string }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) throw new Problem('Missing start date.')
  const conn = await activeConnection(db, userId)
  if (!conn) return { connected: false }
  if (conn.valid_until && new Date(conn.valid_until).getTime() < Date.now()) {
    await markExpired(db, conn.id)
    return { connected: false, expired: true }
  }

  const transactions: BankTransaction[] = []
  let balance: number | null = null
  const attended = !!psu.ip // a request from the app (I'm here), not the scheduler
  try {
    for (const uid of conn.account_uids) {
      let continuation: string | null = null
      for (let page = 0; page < 50; page++) {
        const query = new URLSearchParams({ date_from: dateFrom, transaction_status: 'BOOK' })
        if (continuation) query.set('continuation_key', continuation)
        const data = await eb('GET', `/accounts/${uid}/transactions?${query}`, undefined, psu)
        for (const t of data.transactions ?? []) transactions.push(simplify(t))
        continuation = data.continuation_key ?? null
        if (!continuation) break
      }
      // The balance only when I'm using the app: N26 allows just 4 reads a day while I'm
      // away, so the scheduled syncs spend them on transactions only
      if (attended) {
        const { balances } = await eb('GET', `/accounts/${uid}/balances`, undefined, psu)
        const amount = pickBalance(balances ?? [])
        if (amount !== null) balance = (balance ?? 0) + amount
      }
    }
  } catch (e) {
    // Did N26 withdraw or end the permission? Ask Enable Banking for the session's
    // status rather than guessing from the error's wording
    if (await sessionEnded(conn.session_id)) {
      await markExpired(db, conn.id)
      return { connected: false, expired: true }
    }
    // Something else (bank down, too many requests…): remember it so the app can show it
    await db
      .from('bank_connections')
      .update({ last_error: (e instanceof Error ? e.message : 'Unknown error').slice(0, 300), last_error_at: new Date().toISOString() })
      .eq('id', conn.id)
    throw e
  }

  const now = new Date().toISOString()
  await db
    .from('bank_connections')
    .update({ last_synced_at: now, last_error: null, last_error_at: null, ...(balance !== null ? { balance, balance_at: now } : {}) })
    .eq('id', conn.id)
  return { connected: true, transactions, balance, synced_at: now }
}

/** Ends the connection at Enable Banking (N26 stops sharing) and forgets the session. */
async function disconnect(db: Db, userId: string) {
  const conn = await activeConnection(db, userId)
  let confirmed = true
  if (conn?.session_id) {
    // Already gone at Enable Banking (404) counts as confirmed too
    confirmed = await eb('DELETE', `/sessions/${conn.session_id}`).then(
      () => true,
      (e) => e instanceof Problem && e.status === 404,
    )
  }
  await db
    .from('bank_connections')
    .update({ status: 'revoked', session_id: null, account_uids: [] })
    .eq('user_id', userId)
    .in('status', ['active', 'expired', 'pending'])
  return { disconnected: true, confirmed }
}

/** True when Enable Banking says the session is no longer usable (ended, withdrawn, gone). */
async function sessionEnded(sessionId: string | null): Promise<boolean> {
  if (!sessionId) return true
  try {
    const session = await eb('GET', `/sessions/${sessionId}`)
    return session.status !== 'AUTHORIZED'
  } catch (e) {
    return e instanceof Problem && (e.status === 404 || e.status === 410)
  }
}

/** The permission ended: stop using it and forget the session (useless anyway). */
async function markExpired(db: Db, connectionId: string) {
  await db.from('bank_connections').update({ status: 'expired', session_id: null, account_uids: [] }).eq('id', connectionId)
}

async function activeConnection(db: Db, userId: string) {
  const { data } = await db
    .from('bank_connections')
    .select('id, session_id, account_uids, valid_until')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data as { id: string; session_id: string; account_uids: string[]; valid_until: string | null } | null
}

// ---------------------------------------------------------------------------
// What the app gets back: only what it needs (no account numbers)
// ---------------------------------------------------------------------------

type BankTransaction = {
  ref: string | null // the bank's own id for this payment (for spotting duplicates)
  date: string
  amount: number // positive
  direction: 'in' | 'out'
  party: string // shop or person
  reference: string // payment reference ("McDonald's", "Rent December"...)
  kind: 'card' | 'transfer' | 'other'
}

// deno-lint-ignore no-explicit-any
function simplify(t: any): BankTransaction {
  const direction = t.credit_debit_indicator === 'CRDT' ? 'in' : 'out'
  const counterpart = direction === 'out' ? t.creditor : t.debtor
  const account = direction === 'out' ? t.creditor_account : t.debtor_account
  return {
    ref: t.entry_reference ?? null,
    date: t.booking_date ?? t.value_date ?? t.transaction_date,
    amount: Math.abs(Number(t.transaction_amount?.amount)),
    direction,
    party: String(counterpart?.name ?? '').trim(),
    reference: (Array.isArray(t.remittance_information) ? t.remittance_information : []).join(' ').trim(),
    kind: t.merchant_category_code ? 'card' : account?.iban ? 'transfer' : 'other',
  }
}

// deno-lint-ignore no-explicit-any
function pickBalance(balances: any[]): number | null {
  const order = ['ITAV', 'CLAV', 'XPCD', 'ITBD', 'CLBD']
  const best = [...balances].sort((a, b) => rank(a) - rank(b))[0]
  // deno-lint-ignore no-explicit-any
  function rank(b: any) {
    const i = order.indexOf(b.balance_type)
    return i === -1 ? order.length : i
  }
  const amount = Number(best?.balance_amount?.amount)
  return Number.isFinite(amount) ? amount : null
}

// ---------------------------------------------------------------------------
// Talking to Enable Banking: every request is signed with the private key
// ---------------------------------------------------------------------------

// deno-lint-ignore no-explicit-any
async function eb(method: string, path: string, body?: unknown, psu?: { ip: string; agent: string }): Promise<any> {
  const headers: Record<string, string> = { Authorization: `Bearer ${await signedToken()}`, 'Content-Type': 'application/json' }
  if (psu?.ip) headers['Psu-Ip-Address'] = psu.ip
  if (psu?.agent) headers['Psu-User-Agent'] = psu.agent
  const res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  const text = await res.text()
  let data: Record<string, unknown> = {}
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    data = {}
  }
  if (!res.ok) {
    const detail = String(data.message ?? data.error ?? data.code ?? res.statusText).slice(0, 200)
    throw new Problem(`Enable Banking said: ${detail} (${res.status})`, res.status)
  }
  return data
}

/** A short-lived (5 minute) signed pass, made fresh for each request. */
async function signedToken(): Promise<string> {
  const appId = (Deno.env.get('ENABLE_BANKING_APP_ID') ?? '').trim()
  if (!appId) throw new Problem('The ENABLE_BANKING_APP_ID secret is missing in Supabase.')
  const now = Math.floor(Date.now() / 1000)
  const part = (o: unknown) => base64url(new TextEncoder().encode(JSON.stringify(o)))
  const unsigned = `${part({ typ: 'JWT', alg: 'RS256', kid: appId })}.${part({
    iss: 'enablebanking.com',
    aud: 'api.enablebanking.com',
    iat: now,
    exp: now + 300,
  })}`
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await privateKey(), new TextEncoder().encode(unsigned))
  return `${unsigned}.${base64url(new Uint8Array(signature))}`
}

let keyCache: Promise<CryptoKey> | null = null

/** Reads the private key from the secret (tolerates lost line breaks from pasting). */
function privateKey(): Promise<CryptoKey> {
  keyCache ??= (async () => {
    const pem = Deno.env.get('ENABLE_BANKING_PRIVATE_KEY') ?? ''
    if (!pem.includes('PRIVATE KEY')) throw new Problem('The ENABLE_BANKING_PRIVATE_KEY secret is missing or incomplete in Supabase.')
    const oldFormat = pem.includes('BEGIN RSA PRIVATE KEY')
    const base64 = pem.replace(/-----(BEGIN|END)[^-]*-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '')
    let der = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    if (oldFormat) der = wrapPkcs1(der)
    return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  })()
  keyCache.catch(() => (keyCache = null)) // let a fixed secret work without a restart
  return keyCache
}

/** "BEGIN RSA PRIVATE KEY" (PKCS#1) -> the PKCS#8 wrapping that the browser crypto expects. */
function wrapPkcs1(pkcs1: Uint8Array): Uint8Array {
  const length = (n: number) => {
    if (n < 128) return [n]
    const bytes: number[] = []
    for (; n > 0; n >>= 8) bytes.unshift(n & 0xff)
    return [0x80 | bytes.length, ...bytes]
  }
  const tlv = (tag: number, content: number[]) => [tag, ...length(content.length), ...content]
  const version = [0x02, 0x01, 0x00]
  const rsaAlgorithm = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00]
  return new Uint8Array(tlv(0x30, [...version, ...rsaAlgorithm, ...tlv(0x04, [...pkcs1])]))
}

function base64url(bytes: Uint8Array): string {
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The server-only database key Supabase gives every Edge Function. */
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (legacy) return legacy
  try {
    return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default
  } catch {
    throw new Error('No server key available')
  }
}

// ===========================================================================
// The schedule (3x a day): sync, sort, and one combined notification
// ===========================================================================

type Note = { key: string; title: string; body: string; url: string } // one thing worth telling
type Prefs = { payments: boolean; budgets: boolean; bank: boolean; review: boolean }

async function runSchedule(db: Db, slot: string) {
  // Everyone with a bank connection or a device (in practice: me)
  const { data: conns } = await db.from('bank_connections').select('user_id').in('status', ['active', 'expired'])
  const { data: devices } = await db.from('push_subscriptions').select('user_id')
  const users = [...new Set([...(conns ?? []), ...(devices ?? [])].map((r) => r.user_id as string))]
  const results: Record<string, unknown>[] = []
  for (const userId of users) {
    try {
      results.push(await scheduleForUser(db, userId, slot))
    } catch (e) {
      // The reason goes back to the scheduler too (readable in net._http_response);
      // these messages never contain secrets
      const reason = e instanceof Error ? e.message.slice(0, 300) : 'unknown'
      console.error('schedule error:', reason)
      results.push({ error: reason })
    }
  }
  return { users: users.length, results }
}

async function scheduleForUser(db: Db, userId: string, slot: string) {
  const { data: settings } = await db.from('user_settings').select('notify').eq('user_id', userId).maybeSingle()
  const prefs: Prefs = { payments: true, budgets: true, bank: true, review: true, ...((settings?.notify as Partial<Prefs>) ?? {}) }
  const notes: Note[] = []
  const today = new Date()
  const month = today.toISOString().slice(0, 7)

  // 1. Sync N26 and sort what's new
  const { data: connRow } = await db
    .from('bank_connections')
    .select('id, status, valid_until, last_synced_at')
    .eq('user_id', userId)
    .in('status', ['active', 'expired'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  let synced: { added: number; toReview: number } | null = null
  let syncError: string | null = null
  if (connRow?.status === 'active') {
    let sync: { added: number; toReview: number; expired?: boolean } = { added: 0, toReview: 0 }
    try {
      sync = await serverSync(db, userId, connRow.last_synced_at as string | null)
    } catch (e) {
      // The bank had a problem this time: carry on with budgets and reminders anyway
      syncError = e instanceof Error ? e.message.slice(0, 300) : 'unknown'
      const last = connRow.last_synced_at ? new Date(connRow.last_synced_at as string).getTime() : 0
      if (prefs.bank && Date.now() - last > 24 * 3_600_000) {
        notes.push({
          key: `syncfail|${connRow.id}|${today.toISOString().slice(0, 10)}`, // at most once a day
          title: 'N26 sync isn’t working',
          body: 'EdoBu couldn’t reach N26 for over a day. Open Bank connection to see why.',
          url: `${APP_URL}#/bank`,
        })
      }
    }
    if (!syncError && sync.expired) {
      notes.push({ key: `bank|${connRow.id}|expired`, title: 'N26 sync stopped', body: 'N26’s permission ended. Reconnect in EdoBu to keep syncing.', url: `${APP_URL}#/bank` })
    } else if (!syncError) {
      synced = { added: sync.added, toReview: sync.toReview }
      if (sync.added > 0 && prefs.payments) {
        const payments = `${sync.added} new ${sync.added === 1 ? 'payment' : 'payments'}`
        notes.push({
          key: `payments|${today.toISOString()}`, // a fresh event every time
          title: sync.toReview ? `${payments}, ${sync.toReview} to review` : `${payments} from N26`,
          body: sync.toReview ? 'Tap to sort them in one go.' : 'All sorted automatically.',
          url: sync.toReview ? `${APP_URL}#/review` : APP_URL,
        })
      }
    }
  }

  // 2. Budgets that just reached 90% or went over (once each per month)
  if (prefs.budgets) notes.push(...(await budgetNotes(db, userId, month)))

  // 3. Morning only: bank access ending soon, and the month in review on the 1st
  if (slot === 'morning') {
    if (prefs.bank && connRow?.status === 'active' && connRow.valid_until) {
      const left = Math.floor((new Date(connRow.valid_until as string).getTime() - today.getTime()) / 86_400_000)
      if ([14, 3, 1].includes(left)) {
        notes.push({ key: `bank|${connRow.id}|${left}`, title: `N26 access ends in ${left} ${left === 1 ? 'day' : 'days'}`, body: 'Renew it in a few taps to keep syncing.', url: `${APP_URL}#/bank` })
      }
    }
    if (prefs.review && today.getUTCDate() === 1) {
      const last = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })
      notes.push({ key: `review|${month}`, title: `Your ${last} in review is ready`, body: 'Money, highlights and your rhythm, in a few swipes.', url: APP_URL })
    }
  }

  // Leave out what was already sent
  const keys = notes.map((n) => n.key)
  const { data: sentRows } = keys.length ? await db.from('notification_log').select('key').eq('user_id', userId).in('key', keys) : { data: [] }
  const sent = new Set((sentRows ?? []).map((r) => r.key as string))
  const fresh = notes.filter((n) => !sent.has(n.key))
  if (fresh.length === 0) return { synced, syncError, sent: 0 }

  // ONE notification: the first thing as the title, the rest in the text
  const message =
    fresh.length === 1
      ? fresh[0]
      : { title: fresh[0].title, body: fresh.slice(1).map((n) => n.title).join(' · '), url: fresh[0].url }
  const delivered = await pushTo(db, userId, message)
  if (delivered > 0) {
    await db.from('notification_log').upsert(
      fresh.map((n) => ({ user_id: userId, key: n.key })),
      { onConflict: 'user_id,key', ignoreDuplicates: true },
    )
  }
  return { synced, syncError, sent: delivered, notes: fresh.length }
}

/** Budgets at 90%+ or over this month, each threshold once per month. */
async function budgetNotes(db: Db, userId: string, month: string): Promise<Note[]> {
  const { data: budgets } = await db.from('budgets').select('id, group_id, category_id, amount').eq('user_id', userId)
  if (!budgets?.length) return []
  const { data: categories } = await db.from('categories').select('id, name, type, group_id').eq('user_id', userId)
  const { data: groupRows } = await db.from('spend_groups').select('id, name').eq('user_id', userId)
  const start = `${month}-01`
  const next = new Date(`${start}T00:00:00Z`)
  next.setUTCMonth(next.getUTCMonth() + 1)
  const { data: rows } = await db
    .from('transactions')
    .select('amount, direction, category_id, transaction_splits(category_id, amount), paid_back:paybacks!paybacks_expense_fk(amount)')
    .eq('user_id', userId)
    .gte('date', start)
    .lt('date', next.toISOString().slice(0, 10))
  const byId = new Map((categories ?? []).map((c) => [c.id as string, c]))
  // Spending entries: money out, split parts on their own, no savings/held-for-others
  const entries: { amount: number; category_id: string | null }[] = []
  for (const t of rows ?? []) {
    if (t.direction !== 'out') continue
    // Only what I really paid: minus what someone paid back (same rule as the app)
    const paidBack = ((t.paid_back as { amount: number }[]) ?? []).reduce((sum, p) => sum + Number(p.amount), 0)
    const share = Math.max(0, (Number(t.amount) - paidBack) / Number(t.amount))
    if (share === 0) continue
    const parts = (t.transaction_splits as { category_id: string | null; amount: number }[]) ?? []
    for (const e of parts.length ? parts : [{ category_id: t.category_id as string | null, amount: t.amount as number }]) {
      const type = e.category_id ? byId.get(e.category_id)?.type : undefined
      if (type === 'transfer' || type === 'held') continue
      entries.push({ amount: Number(e.amount) * share, category_id: e.category_id })
    }
  }
  const notes: Note[] = []
  for (const b of budgets) {
    const name = b.category_id ? byId.get(b.category_id as string)?.name : (groupRows ?? []).find((g) => g.id === b.group_id)?.name
    if (!name) continue
    const spent = entries
      .filter((e) => e.category_id && (b.category_id ? e.category_id === b.category_id : byId.get(e.category_id)?.group_id === b.group_id))
      .reduce((sum, e) => sum + Math.round(e.amount * 100), 0) / 100
    const share = spent / Number(b.amount)
    const limit = `€${Number(b.amount).toFixed(2).replace('.', ',')}`
    const spentText = `€${spent.toFixed(2).replace('.', ',')}`
    if (share > 1) {
      notes.push({ key: `budget|${b.id}|${month}|100`, title: `${name} is over budget`, body: `${spentText} of ${limit} this month.`, url: `${APP_URL}#/plan` })
    } else if (share >= 0.9) {
      notes.push({ key: `budget|${b.id}|${month}|90`, title: `${name} at ${Math.round(share * 100)}% of budget`, body: `${spentText} of ${limit} this month.`, url: `${APP_URL}#/plan` })
    }
  }
  return notes
}

// ---------------------------------------------------------------------------
// Syncing on the server: the same steps as the app (src/lib/bank.ts, autoSort.ts)
// ---------------------------------------------------------------------------

const FIRST_SYNC_DAYS = 90
const OVERLAP_DAYS = 5
const SAME_PAYMENT_DAYS = 3

async function serverSync(db: Db, userId: string, lastSynced: string | null): Promise<{ added: number; toReview: number; expired?: boolean }> {
  const from = lastSynced ? new Date(new Date(lastSynced).getTime() - OVERLAP_DAYS * 86_400_000) : new Date(Date.now() - FIRST_SYNC_DAYS * 86_400_000)
  const dateFrom = from.toISOString().slice(0, 10)
  // No "I'm here" details: this is an unattended read (N26 allows 4 a day)
  const answer = (await fetchTransactions(db, userId, dateFrom, { ip: '', agent: '' })) as {
    connected: boolean
    expired?: boolean
    transactions?: BankTransaction[]
  }
  if (!answer.connected) return { added: 0, toReview: 0, expired: !!answer.expired }

  // Fingerprints, exactly like the app makes them
  const seen = new Map<string, number>()
  const rows: (BankTransaction & { merchant: string; description: string; hash: string })[] = []
  for (const t of answer.transactions ?? []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date) || !(t.amount > 0)) continue
    const merchant = t.party || t.reference || 'N26'
    let fingerprint: string
    if (t.ref) fingerprint = `eb|${t.ref}`
    else {
      const identity = [t.date, t.amount.toFixed(2), t.direction, t.party, t.reference].join('|')
      const repeat = seen.get(identity) ?? 0
      seen.set(identity, repeat + 1)
      fingerprint = `ebx|${identity}|${repeat}`
    }
    rows.push({ ...t, merchant, description: t.reference && t.reference !== merchant ? `${merchant} — ${t.reference}` : merchant, hash: await sha256Hex(fingerprint) })
  }

  // Already saved by an earlier sync?
  const known = new Set<string>()
  for (let i = 0; i < rows.length; i += 100) {
    const { data } = await db.from('transactions').select('import_hash').eq('user_id', userId).in('import_hash', rows.slice(i, i + 100).map((r) => r.hash))
    for (const r of data ?? []) known.add(r.import_hash as string)
  }
  let fresh = rows.filter((r) => !known.has(r.hash))

  // Already there from a CSV import or added by hand? (same amount, direction, within a few days)
  if (fresh.length) {
    const start = new Date(new Date(`${dateFrom}T00:00:00Z`).getTime() - SAME_PAYMENT_DAYS * 86_400_000).toISOString().slice(0, 10)
    const { data } = await db.from('transactions').select('date, amount, direction').eq('user_id', userId).in('source', ['csv', 'manual']).gte('date', start)
    const day = (iso: string) => Math.round(new Date(`${iso}T12:00:00Z`).getTime() / 86_400_000)
    const existing = (data ?? []).map((r) => ({ day: day(r.date as string), cents: Math.round(Number(r.amount) * 100), direction: r.direction, used: false }))
    const keep = new Set(fresh)
    for (const maxGap of [0, SAME_PAYMENT_DAYS]) {
      for (const row of fresh) {
        if (!keep.has(row)) continue
        const match = existing.find((e) => !e.used && e.direction === row.direction && e.cents === Math.round(row.amount * 100) && Math.abs(e.day - day(row.date)) <= maxGap)
        if (match) {
          match.used = true
          keep.delete(row)
        }
      }
    }
    fresh = fresh.filter((r) => keep.has(r))
  }
  if (fresh.length === 0) return { added: 0, toReview: 0 }

  // Sort: my rules (longest match wins), then memory (what I chose last time for this shop)
  const { data: categories } = await db.from('categories').select('id, type').eq('user_id', userId)
  const { data: rules } = await db.from('rules').select('match_text, category_id').eq('user_id', userId)
  const { data: history } = await db
    .from('transactions')
    .select('merchant, direction, category_id')
    .eq('user_id', userId)
    .not('merchant', 'is', null)
    .not('category_id', 'is', null)
    .order('date', { ascending: false })
    .limit(5000)
  const typeOf = new Map((categories ?? []).map((c) => [c.id as string, c.type as string]))
  const allowed = { out: ['expense', 'transfer', 'held'], in: ['income', 'reimbursement', 'transfer', 'held'] }
  const fits = (id: string | null | undefined, direction: 'in' | 'out') => (id && allowed[direction].includes(typeOf.get(id) ?? '') ? id : null)
  const normalize = (text: string) => text.toLowerCase().replace(/[^a-zà-ÿ]+/g, ' ').trim()
  const memory = new Map<string, string>()
  for (const h of history ?? []) {
    const key = `${h.direction}|${normalize(h.merchant as string)}`
    if (!key.endsWith('|') && !memory.has(key)) memory.set(key, h.category_id as string)
  }

  const records = fresh.map((row) => {
    const text = row.description.toLowerCase()
    let best: { match_text: string; category_id: string } | null = null
    for (const r of (rules ?? []) as { match_text: string; category_id: string }[]) {
      if (text.includes(r.match_text.toLowerCase()) && (!best || r.match_text.length > best.match_text.length)) best = r
    }
    const byRule = fits(best?.category_id, row.direction)
    const byMemory = byRule ? null : fits(memory.get(`${row.direction}|${normalize(row.merchant)}`), row.direction)
    const categoryId = byRule ?? byMemory
    // Unsure: nothing matched, or money to/from a person that only memory sorted
    const needsReview = !categoryId || (row.kind === 'transfer' && !byRule)
    return {
      user_id: userId, // the server has no logged-in user, so say whose it is
      date: row.date,
      amount: row.amount,
      direction: row.direction,
      merchant: row.merchant,
      description: row.description,
      category_id: categoryId,
      source: 'sync',
      import_hash: row.hash,
      needs_review: needsReview,
    }
  })
  for (let i = 0; i < records.length; i += 200) {
    const { error } = await db.from('transactions').upsert(records.slice(i, i + 200), { onConflict: 'user_id,import_hash', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
  }
  return { added: records.length, toReview: records.filter((r) => r.needs_review).length }
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

// ---------------------------------------------------------------------------
// Sending a push notification to all my devices
// ---------------------------------------------------------------------------

async function pushTo(db: Db, userId: string, message: { title: string; body: string; url: string }): Promise<number> {
  const privateKey = (Deno.env.get('VAPID_PRIVATE_KEY') ?? '').trim()
  if (!privateKey) throw new Problem('The VAPID_PRIVATE_KEY secret is missing in Supabase.')
  webpush.setVapidDetails(APP_URL, VAPID_PUBLIC_KEY, privateKey)
  const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId)
  let delivered = 0
  for (const s of subs ?? []) {
    if (!isPushAddress(s.endpoint)) continue // not a browser push service: never send there
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), { TTL: 6 * 3600, urgency: 'normal' })
      delivered++
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      // The device unsubscribed or the browser forgot it: tidy up
      if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
      else console.error('push failed:', status ?? 'unknown')
    }
  }
  return delivered
}
