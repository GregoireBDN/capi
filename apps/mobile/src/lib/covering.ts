import type { CoveredNames } from '@capi/shared/covered-text'
import { useEffect, useSyncExternalStore } from 'react'

/**
 * While a tester's picture of the screen is taken (#1687), and only then:
 * every text (`ui/T`), field and photo (`ui/covered`) draws itself covered,
 * with the rules of `@capi/shared/covered-text`.
 */
let covering: CoveredNames | null = null
const listeners = new Set<() => void>()

export function cover(names: CoveredNames | null): void {
  covering = names
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const now = () => covering

/** The names to cover, null the rest of the time. */
export const useCovering = (): CoveredNames | null =>
  useSyncExternalStore(subscribe, now, now)

const held = new Set<unknown>()

/**
 * What a screen shows of theirs and no query keeps, a conversation: its
 * names are covered too, as long as it is there.
 */
export function useHeldNames(holding: unknown): void {
  useEffect(() => {
    held.add(holding)
    return () => void held.delete(holding)
  }, [holding])
}

export const heldNames = (): readonly unknown[] => [...held]
