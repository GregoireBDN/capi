import { createContext, useContext, useEffect, useMemo, useRef } from 'react'
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewInstance,
} from 'react-native'

/** How many screens before the end the rest is asked for. */
const AHEAD = 3

type Load = (() => void) | undefined

const LongPageContext = createContext<((load: Load) => void) | null>(null)

/** Around what scrolls: a list in it hears that its end comes near. */
export const LongPage = LongPageContext.Provider

/**
 * A page that scrolls and may hold a list without end (#1955): `props` go on
 * its `ScrollView`, `value` to `LongPage` around its content.
 */
export function useLongPage() {
  const ref = useRef<ScrollViewInstance>(null)
  const state = useRef({ load: undefined as Load, y: 0, page: 0, content: 0 })
  const { value, props } = useMemo(() => {
    const now = state.current
    const look = () => {
      const left = now.content - now.y - now.page
      if (now.page > 0 && left < AHEAD * now.page) now.load?.()
    }
    return {
      value: (load: Load) => {
        now.load = load
        look()
      },
      props: {
        scrollEventThrottle: 32,
        onScroll: ({
          nativeEvent: { contentOffset },
        }: NativeSyntheticEvent<NativeScrollEvent>) => {
          now.y = contentOffset.y
          look()
        },
        onLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
          now.page = layout.height
          look()
        },
        onContentSizeChange: (_width: number, height: number) => {
          now.content = height
        },
      },
    }
  }, [])
  return { ref, value, props }
}

/**
 * Asks for the rest of a list well before its end is in sight. `count` is
 * how many are there: each page that comes is measured before the next one.
 */
export function useNearEnd(load: Load, count: number) {
  const page = useContext(LongPageContext)
  const last = useRef(load)
  useEffect(() => {
    last.current = load
  })
  const goesOn = load !== undefined
  useEffect(() => {
    if (!page || !goesOn) return
    // After the rows just added are laid out.
    const frame = requestAnimationFrame(() => page(() => last.current?.()))
    return () => {
      cancelAnimationFrame(frame)
      page(undefined)
    }
  }, [page, goesOn, count])
}
