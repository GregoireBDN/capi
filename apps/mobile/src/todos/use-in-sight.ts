import { useCallback, useContext, useEffect, useRef } from 'react'
import type { ComponentRef } from 'react'
import { Keyboard } from 'react-native'
import type { View } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { HeadWatchContext } from '#/lib/head-figure'

/** Between the key and the keyboard. */
const GAP = 14

/**
 * The key under a field of the page (« Enregistrer ») comes above the
 * keyboard as it opens: `scrollTo` moves the page to where it is seen.
 */
export function useInSight(scrollTo: (y: number) => void) {
  const watch = useContext(HeadWatchContext)
  const still = useSharedValue(0)
  const moved = watch?.moved ?? still
  const key = useRef<ComponentRef<typeof View>>(null)
  const show = useCallback(
    (top: number) =>
      key.current?.measureInWindow((...box) => {
        const [, y, , height] = box
        const hidden = y + height + GAP - top
        if (hidden > 0) scrollTo(moved.value + hidden)
      }),
    [moved, scrollTo],
  )
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', (event) =>
      show(event.endCoordinates.screenY),
    )
    return () => shown.remove()
  }, [show])
  return key
}
