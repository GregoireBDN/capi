import { useMemo, useSyncExternalStore } from 'react'

/**
 * Which pages the owner keeps in the computer's sidebar (#1475): the paths
 * of its entries, the others being tiles of the Menu page. Remembered in this
 * browser only (`localStorage`), like the fold of the column: nothing is
 * sent to the server. Absent, the sidebar shows its default short list.
 */
export const SIDEBAR_PAGES_STORAGE_KEY = 'capi.sidebar-pages'

const CHANGED = 'capi:sidebar-pages'

function read(): string | null {
  try {
    return localStorage.getItem(SIDEBAR_PAGES_STORAGE_KEY)
  } catch {
    // Storage refused (private mode): the default list.
    return null
  }
}

function subscribe(listener: () => void): () => void {
  window.addEventListener(CHANGED, listener)
  window.addEventListener('storage', listener)
  return () => {
    window.removeEventListener(CHANGED, listener)
    window.removeEventListener('storage', listener)
  }
}

/** The stored paths, or `null` when nothing valid is stored. */
export function parseSidebarPages(raw: string | null): string[] | null {
  if (raw === null) return null
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return null
    return value.filter((entry): entry is string => typeof entry === 'string')
  } catch {
    return null
  }
}

/** Keeps `pages` as the sidebar's list, in this browser. */
export function saveSidebarPages(pages: readonly string[]): void {
  try {
    localStorage.setItem(SIDEBAR_PAGES_STORAGE_KEY, JSON.stringify(pages))
  } catch {
    // Not remembered.
  }
  window.dispatchEvent(new Event(CHANGED))
}

/**
 * The owner's sidebar pages, `null` for the default list; the server and
 * the first render draw the default, so both agree.
 */
export function useSidebarPages(): string[] | null {
  const raw = useSyncExternalStore(subscribe, read, () => null)
  return useMemo(() => parseSidebarPages(raw), [raw])
}
