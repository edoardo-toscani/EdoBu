// App lock: asks for the phone's fingerprint (or its screen-lock PIN/pattern) when the
// app opens, and when I come back after more than a minute away.
//
// How it works: the phone's built-in "passkey" system (WebAuthn) creates a key that
// only this phone's fingerprint/PIN can use. Unlocking = asking the phone to use that
// key, which it only does after checking my fingerprint or PIN.
//
// What it protects: someone picking up my unlocked phone can't open EdoBu and look.
// It's a lock on this device's screen, not extra protection for the data itself
// (that's what my password and Row Level Security do).
import { useCallback, useEffect, useRef, useState } from 'react'

const STORAGE_KEY = 'edobu.lockCredentialId' // per device: each phone gets its own key
const AWAY_LIMIT_MS = 60_000 // lock again after more than 1 minute away

function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(n))
}

function toBase64(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
}

function savedCredentialId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/** Does this device have a fingerprint / screen lock the app can use? */
export async function lockSupported(): Promise<boolean> {
  try {
    return (
      'PublicKeyCredential' in window &&
      (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
    )
  } catch {
    return false
  }
}

export function lockEnabled(): boolean {
  return savedCredentialId() !== null
}

/** Turns the lock on: the phone asks for my fingerprint/PIN once to create the key. */
export async function enableLock(email: string): Promise<void> {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: randomBytes(32),
      rp: { name: 'EdoBu' },
      user: { id: randomBytes(16), name: email, displayName: email },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 }, // the two key types phones support
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform', // this phone, not a USB key
        userVerification: 'required', // must check fingerprint/PIN
        residentKey: 'discouraged',
      },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!credential) throw new Error('The phone did not create a key.')
  localStorage.setItem(STORAGE_KEY, toBase64(credential.rawId))
}

export function disableLock(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // nothing to remove
  }
}

/** Asks the phone to check my fingerprint/PIN. Resolves true if it did. */
async function verify(): Promise<boolean> {
  const id = savedCredentialId()
  if (!id) return true
  try {
    const result = await navigator.credentials.get({
      publicKey: {
        challenge: randomBytes(32),
        allowCredentials: [{ type: 'public-key', id: fromBase64(id) }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return result !== null
  } catch {
    return false // cancelled, or the fingerprint didn't match
  }
}

/**
 * Tracks whether the app is locked. Locked when it opens (if the lock is on),
 * and again when I come back after more than a minute away.
 */
export function useAppLock() {
  const [locked, setLocked] = useState(lockEnabled)
  const hiddenAt = useRef<number | null>(null)

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now()
      } else if (hiddenAt.current && Date.now() - hiddenAt.current > AWAY_LIMIT_MS && lockEnabled()) {
        setLocked(true)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const unlock = useCallback(async () => {
    const ok = await verify()
    if (ok) setLocked(false)
    return ok
  }, [])

  return { locked, unlock }
}
