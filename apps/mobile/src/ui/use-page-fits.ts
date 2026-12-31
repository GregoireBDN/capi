import { useEffect, useState } from 'react'
import { Keyboard, Platform } from 'react-native'
import type { ScrollViewProps } from 'react-native'

type Measures = Required<
  Pick<ScrollViewProps, 'onLayout' | 'onContentSizeChange'>
>

/** Whether the keyboard is out, or on its way. */
function useKeyboardOut(): boolean {
  const [out, setOut] = useState(false)
  useEffect(() => {
    const when = Platform.OS === 'ios' ? 'Will' : 'Did'
    const show = Keyboard.addListener(`keyboard${when}Show`, () => setOut(true))
    const hide = Keyboard.addListener(`keyboard${when}Hide`, () =>
      setOut(false),
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
  return out
}

/**
 * Whether a page is seen whole, so that a finger may pull it down rather
 * than scroll it. Never over a keyboard: the finger puts that one away.
 */
export function usePageFits(): { fits: boolean; measures: Measures } {
  const [room, setRoom] = useState(0)
  const [needs, setNeeds] = useState(Infinity)
  const out = useKeyboardOut()
  return {
    fits: !out && needs <= room + 1,
    measures: {
      onLayout: ({ nativeEvent }) => setRoom(nativeEvent.layout.height),
      onContentSizeChange: (_width, height) => setNeeds(height),
    },
  }
}
