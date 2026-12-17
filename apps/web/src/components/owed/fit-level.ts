import { useLayoutEffect, useRef, useState } from 'react'

/**
 * How much a row of words must be shortened to fit its box: 0 when it fits
 * as written, then one step more each time it still overflows, up to `max`
 * (the owed talk bar, #1179). Starts again from 0 when the box or `key`
 * changes, so a wider phone or new amounts get the full words back.
 */
export function useFitLevel(max: number, key: string) {
  const ref = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ level: 0, key, width: 0 })
  const level = fit.key === key ? fit.level : 0

  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const overflows = box.scrollWidth > box.clientWidth + 1
    if (overflows && level < max) {
      setFit({ level: level + 1, key, width: box.clientWidth })
    } else if (fit.key !== key) {
      setFit({ level, key, width: box.clientWidth })
    }
  }, [level, max, key, fit.key])

  useLayoutEffect(() => {
    const box = ref.current
    if (!box || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      setFit((now) =>
        now.width === box.clientWidth
          ? now
          : { level: 0, key: now.key, width: box.clientWidth },
      )
    })
    observer.observe(box)
    return () => {
      observer.disconnect()
    }
  }, [])

  return { ref, level }
}
