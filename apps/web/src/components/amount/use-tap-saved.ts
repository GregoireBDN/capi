import { useEffect, useRef, useState } from 'react'

/** After the last tap on − / +, how long before the value is saved. */
const SAVE_AFTER_MS = 500

/**
 * A value set by − / + on a page, with no « Enregistrer » (#1273, #1879):
 * shown at once, saved once the taps stop (and when the page is left before
 * that). `save` says when it is over: what is stored then shows again.
 */
export function useTapSaved(
  stored: number,
  save: (value: number, onSettled: () => void) => void,
) {
  /** What was tapped and is not saved yet; null, what is stored. */
  const [tapped, setTapped] = useState<number | null>(null)
  const waiting = useRef<{ timer: number; send: () => void }>(null)

  function set(value: number) {
    setTapped(value)
    if (waiting.current) window.clearTimeout(waiting.current.timer)
    const send = () => {
      waiting.current = null
      save(value, () =>
        setTapped((current) => (current === value ? null : current)),
      )
    }
    waiting.current = { timer: window.setTimeout(send, SAVE_AFTER_MS), send }
  }
  useEffect(
    () => () => {
      if (!waiting.current) return
      window.clearTimeout(waiting.current.timer)
      waiting.current.send()
    },
    [],
  )
  return { value: tapped ?? stored, set }
}
