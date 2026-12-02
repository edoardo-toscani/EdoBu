// "Hide amounts": one tap on the eye button (top of every screen) replaces every
// amount with €•••• and every percentage with ••%, so I can use EdoBu in public or
// show it to a friend. Charts keep their shapes, numbers disappear.
// Remembered per device (it's about who's looking at this screen).
import { createContext, useContext } from 'react'

const KEY = 'edobu.hideAmounts'

let hidden = (() => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
})()

/** Are amounts hidden right now? (Read by the money and percentage formatters.) */
export function amountsHidden(): boolean {
  return hidden
}

/** Changes it for this device. The app re-draws through PrivacyContext. */
export function setAmountsHidden(next: boolean): void {
  hidden = next
  try {
    if (next) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // private browsing: it still works until the app is closed
  }
}

export const MASKED_MONEY = '€••••'

/** A percentage text like "44%", or ••% while amounts are hidden. */
export function maskPercent(text: string): string {
  return hidden ? '••%' : text
}

export const PrivacyContext = createContext<{ hidden: boolean; toggle: () => void }>({ hidden: false, toggle: () => {} })

export function usePrivacy() {
  return useContext(PrivacyContext)
}
