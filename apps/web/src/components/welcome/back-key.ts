import type { WelcomeAccountKind, WelcomeStep } from '@capi/shared/welcome'
import { welcomeStepBefore } from '@capi/shared/welcome'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useSyncExternalStore } from 'react'

/**
 * How many times the browser's back stays in the welcome from a screen:
 * one for each screen before it (`welcomeStepBefore`, the app's edge
 * swipe), and one more where the way back ends on a screen that is not the
 * first (« Capi lit », « Ton mois »), which holds.
 */
export function backDepth(
  step: WelcomeStep,
  another: WelcomeAccountKind | undefined,
): number {
  let depth = 0
  let at = step
  for (;;) {
    const before = welcomeStepBefore(at, another)
    if (!before) break
    depth += 1
    at = before
  }
  return at === 'demo' ? depth : depth + 1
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

/** A step that has screens of its own (#1954): how many, and its way back. */
export interface StepTrail {
  depth: number
  back: () => void
}

/** Says how deep a step is in its own screens, and its way back from there. */
export function useStepTrail(
  onTrail: (trail: StepTrail | null) => void,
  depth: number,
  back: () => void,
) {
  const last = useRef(back)
  useEffect(() => {
    last.current = back
  })
  useEffect(() => {
    onTrail({ depth, back: () => last.current() })
    return () => onTrail(null)
  }, [onTrail, depth])
}

/**
 * The welcome's own use of the back key: from `step`, the browser's back
 * shows the screen before (`show`), and holds where there is none or while
 * a request runs (`busy`). A step with screens of its own (`trail`) goes
 * back through them first.
 */
export function useWelcomeBack({
  step,
  another,
  trail,
  busy,
  show,
}: {
  step: WelcomeStep
  /** The kind of the account being added after the first. */
  another: WelcomeAccountKind | undefined
  trail: StepTrail | null
  busy: boolean
  show: (before: WelcomeStep) => void
}) {
  const inner = trail ? trail.depth - 1 : 0
  useBackKey(backDepth(step, another) + inner, () => {
    if (trail) {
      trail.back()
      return true
    }
    const before = busy ? null : welcomeStepBefore(step, another)
    if (before) show(before)
    return before !== null
  })
}
