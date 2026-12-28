import type { WelcomeStep } from '@capi/shared/welcome'
import { welcomeStepBefore } from '@capi/shared/welcome'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useSyncExternalStore } from 'react'

/** A screen of the welcome: its step and, in « Un autre compte », a kind. */
export interface WelcomeScreen {
  step: WelcomeStep
  /** « Un autre compte » shows the ways of a kind, not the kinds. */
  picked: boolean
}

/**
 * The screen the browser's back goes to (#1589), the app's edge swipe
 * (`welcomeStepBefore`) plus the web's own screen inside « Un autre
 * compte »; null where there is none or where a key decides.
 */
export function screenBefore(
  { step, picked }: WelcomeScreen,
  another: boolean,
): WelcomeScreen | null {
  if (step === 'another' && picked) return { step, picked: false }
  const before = welcomeStepBefore(step, another)
  return before && { step: before, picked: before === 'another' && picked }
}

/**
 * How many times the browser's back stays in the welcome from a screen:
 * one for each screen before it, and one more where the way back ends on
 * a screen that is not the first (« Capi lit », « Ton mois »), which holds.
 */
export function backDepth(screen: WelcomeScreen, another: boolean): number {
  let depth = 0
  let at = screen
  for (;;) {
    const before = screenBefore(at, another)
    if (!before) break
    depth += 1
    at = before
  }
  return at.step === 'ways' ? depth : depth + 1
}

const depthOf = (state: unknown): number =>
  (state as { welcomeDepth?: number } | undefined)?.welcomeDepth ?? 0

/**
 * The browser's back inside the welcome (#1589): the page keeps one
 * history entry for each screen under the one shown (`depth`), so a back
 * pops one and `onBack` shows the screen before, instead of leaving
 * `/bienvenue`. `onBack` answers whether it moved; when it did not (a
 * screen that holds, a request running), the entry is put back. A change
 * of screen by a key is followed: entries are added or taken away to
 * match.
 */
export function useBackKey(depth: number, onBack: () => boolean) {
  const { history } = useRouter()
  const entries = useSyncExternalStore(
    history.subscribe,
    () => depthOf(history.location.state),
    () => 0,
  )
  const seen = useRef(entries)
  /** A move of ours is on its way: not the user's back. */
  const own = useRef(false)
  const back = useRef(onBack)
  useEffect(() => {
    back.current = onBack
  })
  useEffect(() => {
    const before = seen.current
    seen.current = entries
    // The user's back: the screen before, and the entries already match.
    if (entries < before && !own.current && back.current()) return
    if (entries !== before) own.current = false
    const now = depthOf(history.location.state)
    for (let next = now + 1; next <= depth; next += 1) {
      history.push(history.location.href, { welcomeDepth: next })
    }
    if (depth < now && !own.current) {
      own.current = true
      history.go(depth - now)
    }
  }, [depth, entries, history])
}

/**
 * The welcome's own use of the back key: from `screen`, the browser's back
 * shows the screen before (`show`), and holds where there is none or while
 * a request runs (`busy`).
 */
export function useWelcomeBack({
  screen,
  another,
  busy,
  show,
}: {
  screen: WelcomeScreen
  /** An account is being added after the first. */
  another: boolean
  busy: boolean
  show: (before: WelcomeScreen) => void
}) {
  useBackKey(backDepth(screen, another), () => {
    const before = busy ? null : screenBefore(screen, another)
    if (before) show(before)
    return before !== null
  })
}
