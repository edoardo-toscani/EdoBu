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
//
// Every request must come from my logged-in EdoBu session; anything else is refused.
// Deployed by pasting this file in Supabase -> Edge Functions -> "bank".

import { createClient } from 'npm:@supabase/supabase-js@2'

const API = 'https://api.enablebanking.com'
const BANK = { name: 'N26', country: 'IT' }
const REDIRECT_URL = 'https://edo-bu.vercel.app/' // must match the app registered at Enable Banking
const ALLOWED_ORIGINS = ['https://edo-bu.vercel.app', 'http://localhost:5173']
const MAX_CONSENT_DAYS = 180
const APPROVE_WITHIN_MINUTES = 30

/** A problem worth showing to me in the app (never contains secrets). */
class Problem extends Error {}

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

  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } })

    // Who's asking? Only a valid, logged-in EdoBu session gets through.
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: auth } = token ? await db.auth.getUser(token) : { data: { user: null } }
    const user = auth.user
    if (!user) return reply(401, { error: 'Please log in to EdoBu again.' })

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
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
      default:
        return reply(400, { error: 'Unknown action.' })
    }
  } catch (e) {
    if (e instanceof Problem) return reply(400, { error: e.message })
    console.error('bank function error:', e instanceof Error ? e.message : 'unknown')
    return reply(500, { error: 'Something went wrong on the server. Try again in a minute.' })
  }
})

type Db = ReturnType<typeof createClient>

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
    await db.from('bank_connections').update({ status: 'expired' }).eq('id', conn.id)
    return { connected: false, expired: true }
  }

  const transactions: BankTransaction[] = []
  let balance: number | null = null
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
      const { balances } = await eb('GET', `/accounts/${uid}/balances`, undefined, psu)
      const amount = pickBalance(balances ?? [])
      if (amount !== null) balance = (balance ?? 0) + amount
    }
  } catch (e) {
    // N26 withdrew or ended the permission
    if (e instanceof Problem && /expired|revoked|EXPIRED|REVOKED|consent/i.test(e.message)) {
      await db.from('bank_connections').update({ status: 'expired' }).eq('id', conn.id)
      return { connected: false, expired: true }
    }
    throw e
  }

  const now = new Date().toISOString()
  await db
    .from('bank_connections')
    .update({ last_synced_at: now, ...(balance !== null ? { balance, balance_at: now } : {}) })
    .eq('id', conn.id)
  return { connected: true, transactions, balance, synced_at: now }
}

/** Ends the connection at Enable Banking (N26 stops sharing) and forgets the session. */
async function disconnect(db: Db, userId: string) {
  const conn = await activeConnection(db, userId)
  if (conn?.session_id) await eb('DELETE', `/sessions/${conn.session_id}`).catch(() => {})
  await db
    .from('bank_connections')
    .update({ status: 'revoked', session_id: null, account_uids: [] })
    .eq('user_id', userId)
    .in('status', ['active', 'expired', 'pending'])
  return { disconnected: true }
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
    throw new Problem(`Enable Banking said: ${detail} (${res.status})`)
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
