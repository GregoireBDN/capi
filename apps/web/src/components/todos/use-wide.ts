import { useSyncExternalStore } from 'react'

/** As the shell's own: its column shows from there. */
const WIDE = '(min-width: 768px)'

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * A computer or a phone, known from the first paint: the two layouts of
 * « À faire » hold the same fields, so only one is ever drawn. Null on the
 * server.
 */
export const useWide = (): boolean | null =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => null,
  )
