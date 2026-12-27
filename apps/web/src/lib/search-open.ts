import { useSyncExternalStore } from 'react'

/**
 * Whether the search that finds anything (#1570) is open. Kept out of the
 * components so the header's magnifier and the sidebar's row (`app-nav`)
 * open a panel that itself reads the navigation (`components/search`)
 * without the two folders importing each other.
 */
let open = false
const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setSearchOpen(next: boolean): void {
  if (next === open) return
  open = next
  for (const listener of listeners) listener()
}

export function toggleSearch(): void {
  setSearchOpen(!open)
}

export function useSearchOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  )
}

const noChange = () => () => {}

/** The keys that open the search, as this computer names them. */
export function useSearchShortcut(): string {
  return useSyncExternalStore(
    noChange,
    () => (/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘K' : 'Ctrl K'),
    () => 'Ctrl K',
  )
}
