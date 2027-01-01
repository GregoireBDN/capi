import { useEffect, useRef, useState } from 'react'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { toastFailed } from '#/ui/Toast'

/** After the last tap on − / +, how long before the value is saved. */
const SAVE_AFTER_MS = 500

/**
 * A value set by − / + on a page, with no « Enregistrer » (#1273, #1879):
 * shown at once, saved once the taps stop (and when the page is left before
 * that). A refused save is said and what is stored shows again. The web's
 * `useTapSaved`.
 */
export function useTapSaved(
  stored: number,
  save: (value: number) => Promise<unknown>,
) {
  /** What was tapped and is not saved yet; null, what is stored. */
  const [tapped, setTapped] = useState<number | null>(null)
  const waiting = useRef<{
    timer: ReturnType<typeof setTimeout>
    send: () => void
  } | null>(null)
  const latest = useRef(save)
  latest.current = save

  async function send(value: number) {
    waiting.current = null
    try {
      await latest.current(value)
      haptic.done()
    } catch (problem) {
      haptic.refused()
      toastFailed(saveFailure(problem))
    }
    setTapped((current) => (current === value ? null : current))
  }
  function set(value: number) {
    setTapped(value)
    if (waiting.current) clearTimeout(waiting.current.timer)
    const run = () => void send(value)
    waiting.current = { timer: setTimeout(run, SAVE_AFTER_MS), send: run }
  }
  useEffect(
    () => () => {
      if (!waiting.current) return
      clearTimeout(waiting.current.timer)
      waiting.current.send()
    },
    [],
  )
  return { value: tapped ?? stored, set }
}
