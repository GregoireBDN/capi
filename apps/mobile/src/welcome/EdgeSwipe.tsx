import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'

/** How far the finger goes for it to count. */
const SWIPE = 50

/**
 * The welcome's own swipe from the left edge (the owner, 2026-12-28: the
 * system's closed the whole welcome): `onBack` goes back one screen.
 */
export function EdgeSwipe({ onBack }: { onBack: () => void }) {
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX(12)
    .failOffsetY([-20, 20])
    .onEnd((event) => {
      if (event.translationX >= SWIPE) onBack()
    })
  return (
    <GestureDetector gesture={swipe}>
      <View
        collapsable={false}
        style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 22 }}
      />
    </GestureDetector>
  )
}
