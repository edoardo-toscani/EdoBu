// Lets any screen open the slide-in menu (the EB button top-left) without
// passing a callback through every component.
import { createContext, useContext } from 'react'

export const OpenMenuContext = createContext<() => void>(() => {})

export function useOpenMenu(): () => void {
  return useContext(OpenMenuContext)
}
