import { useCallback, useEffect, useRef, useState } from 'react'
import { APP_SCROLL_ID } from './app-scroll'

/**
 * Which section of a page is passing under its header: each section hands
 * its title's element (`place`), and `current` is the last one whose title
 * has gone under the header's bar, null before the first. The page draws
 * that section's title in the folded header (`PageHeader`'s `stuck`), so
 * what the title offers (« + Ajouter ») stays at hand down the list.
 */
export function useStuckSection<TKey extends string>() {
  const titles = useRef(new Map<TKey, HTMLElement>())
  const [current, setCurrent] = useState<TKey | null>(null)
  const place = useCallback((key: TKey, title: HTMLElement | null) => {
    if (title) titles.current.set(key, title)
    else titles.current.delete(key)
  }, [])
  useEffect(() => {
    const scroller = document.getElementById(APP_SCROLL_ID)
    const bar = document.querySelector('[data-page-header-bar]')
    if (!scroller || !bar) return
    const settle = () => {
      const line = bar.getBoundingClientRect().bottom
      let under: TKey | null = null
      let last = -Infinity
      for (const [key, title] of titles.current) {
        const bottom = title.getBoundingClientRect().bottom
        if (bottom <= line && bottom > last) {
          under = key
          last = bottom
        }
      }
      setCurrent(under)
    }
    scroller.addEventListener('scroll', settle, { passive: true })
    return () => scroller.removeEventListener('scroll', settle)
  }, [])
  return { current, place }
}
