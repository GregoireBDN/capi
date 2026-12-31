import { useEffect, useLayoutEffect, useRef } from 'react'
import { subscribeDiscreet } from '@capi/shared/discreet'
import { appScrollTop, scrollAppTo } from './app-scroll'

/** How long the page takes to be whole again, its header at its place. */
const DRAWN_IN = 150

/**
 * « Mode discret » draws the whole page anew (`routes/_app.tsx`): the reader
 * stays where they were, and the folded header does not play its move again
 * (`data-redrawn`, `globals.css`). `drawing` changes with each new drawing.
 */
export function useKeptScroll(drawing: unknown) {
  const left = useRef(0)
  // Told before React draws: the page left is still there to be read.
  useEffect(
    () =>
      subscribeDiscreet(() => {
        left.current = appScrollTop()
      }),
    [],
  )
  useLayoutEffect(() => {
    const top = left.current
    left.current = 0
    if (top <= 0) return
    const root = document.documentElement
    root.setAttribute('data-redrawn', '')
    scrollAppTo({ top, behavior: 'instant' })
    const drawn = setTimeout(
      () => root.removeAttribute('data-redrawn'),
      DRAWN_IN,
    )
    return () => {
      clearTimeout(drawn)
      root.removeAttribute('data-redrawn')
    }
  }, [drawing])
}
