import { useSyncExternalStore } from 'react'
import { LARGEST_TEXT } from '#/ui/T'

/** « Grand texte » in the gallery: the largest the app follows. */
let large = false
const listeners = new Set<() => void>()

export function toggleLargeText() {
  large = !large
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useTextScale = () =>
  useSyncExternalStore(subscribe, () => (large ? LARGEST_TEXT : 1))
