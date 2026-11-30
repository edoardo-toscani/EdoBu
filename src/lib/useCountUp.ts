// The one animation in DESIGN.md: the big number counts up briefly when it changes
// (e.g. switching month). Skipped entirely when "reduce motion" is on.
import { useEffect, useRef, useState } from 'react'

const DURATION_MS = 500

export function useCountUp(target: number): number {
  const [shown, setShown] = useState(target)
  const from = useRef(target)

  useEffect(() => {
    const start = from.current
    from.current = target
    if (start === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(target)
      return
    }
    let frame = 0
    const began = performance.now()
    const step = (now: number) => {
      const progress = Math.min((now - began) / DURATION_MS, 1)
      const eased = 1 - (1 - progress) ** 3 // fast start, gentle stop
      setShown(start + (target - start) * eased)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])

  return shown
}
