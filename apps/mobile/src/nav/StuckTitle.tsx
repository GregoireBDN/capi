import { useCallback, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { useFoldedTop } from './Screen'

/** A page's side room (`Screen`): the band goes from edge to edge. */
const EDGE = 20

/**
 * Which group of a page is passing under its top: each group tells where
 * it starts (`place`, from its `onLayout`), the page how far it has
 * scrolled and where its first block starts (`moved`, `Screen`'s
 * `onMoved`); `current` is the last group whose title has gone under the
 * folded top, null before the first. The groups are placed from the first
 * one: a browser does not say again where a block is once the page's top
 * has taken its room.
 */
export function useStuckGroup<TKey extends string>() {
  const top = useFoldedTop()
  const starts = useRef<Partial<Record<TKey, number>>>({})
  // Null until the page has moved: nothing stays at its very top.
  const at = useRef<{ y: number; first: number } | null>(null)
  // Only a change of group draws the page again.
  const [current, setCurrent] = useState<TKey | null>(null)
  const settle = useCallback(() => {
    if (!at.current) return
    const all = Object.values<number | undefined>(starts.current)
    const first = Math.min(...all.filter((start) => start !== undefined))
    // Where the page's top ends, counted from the first group.
    const line = at.current.y + top - at.current.first + first
    let under: TKey | null = null
    let last = -1
    for (const key of Object.keys(starts.current) as TKey[]) {
      const start = starts.current[key]
      if (start !== undefined && start <= line && start > last) {
        under = key
        last = start
      }
    }
    setCurrent(under)
  }, [top])
  const place = useCallback(
    (key: TKey, start: number) => {
      starts.current[key] = start
      settle()
    },
    [settle],
  )
  const moved = useCallback(
    (y: number, first: number) => {
      at.current = { y, first }
      settle()
    },
    [settle],
  )
  return { current, place, moved }
}

/**
 * A group's title kept in sight right under the page's folded top while
 * its rows scroll (Catégories, the owner's « Le titre reste », 2026-12-30):
 * drawn over the page, beside its `Screen`, with the title the group
 * itself draws.
 */
export function StuckTitle({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const top = useFoldedTop()
  return (
    <View
      style={{
        position: 'absolute',
        top,
        left: 0,
        right: 0,
        paddingHorizontal: EDGE,
        paddingTop: 4,
        paddingBottom: 8,
        backgroundColor: theme.background,
      }}
    >
      {children}
    </View>
  )
}
