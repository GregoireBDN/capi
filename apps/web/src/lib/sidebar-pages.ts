import { useMemo, useSyncExternalStore } from 'react'

/**
 * Where the owner put each page on a computer (#1475): the paths of the
 * sidebar's entries and of the Menu page's tiles, each in his order.
 * Remembered in this browser only (`localStorage`), like the fold of the
 * column: nothing is sent to the server. Absent, the default lists.
 */
export interface SidebarPages {
  /** The sidebar's pages, after the dashboard, in order. */
  bar: string[]
  /** The Menu page's tiles, in order. */
  menu: string[]
}

export const SIDEBAR_PAGES_STORAGE_KEY = 'capi.sidebar-pages'

const CHANGED = 'capi:sidebar-pages'

function read(): string | null {
  try {
    return localStorage.getItem(SIDEBAR_PAGES_STORAGE_KEY)
  } catch {
    // Storage refused (private mode): the default lists.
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

function paths(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  return value.filter((entry): entry is string => typeof entry === 'string')
}

/** The stored lists, or `null` when nothing valid is stored. */
export function parseSidebarPages(raw: string | null): SidebarPages | null {
  if (raw === null) return null
  try {
    const value = JSON.parse(raw) as { bar?: unknown; menu?: unknown } | null
    const bar = paths(value?.bar)
    const menu = paths(value?.menu)
    return bar && menu ? { bar, menu } : null
  } catch {
    return null
  }
}

/** Keeps `pages` as the owner's lists, in this browser. */
export function saveSidebarPages(pages: SidebarPages): void {
  try {
    localStorage.setItem(SIDEBAR_PAGES_STORAGE_KEY, JSON.stringify(pages))
  } catch {
    // Not remembered.
  }
  window.dispatchEvent(new Event(CHANGED))
}

/**
 * The owner's lists, `null` for the default ones; the server and the first
 * render draw the default, so both agree.
 */
export function useSidebarPages(): SidebarPages | null {
  const raw = useSyncExternalStore(subscribe, read, () => null)
  return useMemo(() => parseSidebarPages(raw), [raw])
}
