// Phone notifications (Web Push). Turning them on asks the browser for permission,
// then saves this device's push address in Supabase (push_subscriptions), so the
// server can send to it. Which kinds I want is in user_settings.notify.
import { supabase } from './supabase'

/** The public half of EdoBu's push key pair (not secret; the server has the private half). */
const VAPID_PUBLIC_KEY = 'BDVACV0VwYpnp8GqqQ0p55VWqZzQOOOHeDg0rhCNg70CqeGkvkInvNxJmUg81M1UkELrwG-WuiNRvlFOSCkJUyw'

export type NotifyPrefs = { payments: boolean; budgets: boolean; bank: boolean; review: boolean }
export const DEFAULT_PREFS: NotifyPrefs = { payments: true, budgets: true, bank: true, review: true }

export type PushState = 'unsupported' | 'needs-install' | 'blocked' | 'off' | 'on'

/** Can this device get notifications, and are they on? */
export async function pushState(): Promise<PushState> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) return 'needs-install' // the service worker only runs on the live site
  const subscription = await registration.pushManager.getSubscription()
  return subscription ? 'on' : 'off'
}

/** Asks permission and registers this device. Returns an error sentence, or ''. */
export async function turnOnPush(): Promise<string> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'Notifications weren’t allowed. You can allow them in the browser’s site settings.'
  const registration = await navigator.serviceWorker.ready
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(VAPID_PUBLIC_KEY) }))
  const json = subscription.toJSON()
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: subscription.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth, device: deviceName() },
    { onConflict: 'endpoint' },
  )
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** Stops notifications on this device. */
export async function turnOffPush(): Promise<string> {
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return ''
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
  await subscription.unsubscribe()
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** Sends a test notification to all my devices (through the server). */
export async function sendTestPush(): Promise<string> {
  const { data, error } = await supabase.functions.invoke('bank', { body: { action: 'test-push' } })
  if (error) {
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (body?.error) return body.error
    } catch {
      // keep the general sentence
    }
    return 'Couldn’t send the test. Check your connection and try again.'
  }
  return data?.sent ? '' : 'No device received it. Turn notifications on again on this device.'
}

export async function fetchNotifyPrefs(): Promise<NotifyPrefs> {
  const { data, error } = await supabase.from('user_settings').select('notify').maybeSingle()
  if (error) throw new Error(error.message)
  return { ...DEFAULT_PREFS, ...((data?.notify as Partial<NotifyPrefs>) ?? {}) }
}

export async function saveNotifyPrefs(prefs: NotifyPrefs): Promise<string> {
  const { error } = await supabase.from('user_settings').upsert({ notify: prefs, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
  return error ? `${error.message}. Check your connection and try again.` : ''
}

/** How many devices have notifications on (to show "on 2 devices"). */
export async function countDevices(): Promise<number> {
  const { count, error } = await supabase.from('push_subscriptions').select('id', { count: 'exact', head: true })
  if (error) throw new Error(error.message)
  return count ?? 0
}

function deviceName(): string {
  const ua = navigator.userAgent
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : 'Device'
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  return `${os} · ${browser}`
}

function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> {
  const base64 = (text + '='.repeat((4 - (text.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}

/**
 * Logging out: first stop notifications on this device (so a logged-out phone
 * doesn't keep showing amounts), then end the session.
 */
export async function logOut(): Promise<void> {
  try {
    await turnOffPush()
  } catch {
    // no notifications here, or offline: log out anyway
  }
  await supabase.auth.signOut()
}
