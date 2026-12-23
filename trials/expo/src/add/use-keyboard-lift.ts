import { useEffect } from 'react'
import { Keyboard, Platform } from 'react-native'
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated'

/** The keyboard's height, moving in step with it. */
export function useKeyboardLift() {
  const lift = useSharedValue(0)
  useEffect(() => {
    const ios = Platform.OS === 'ios'
    const glide = (height: number, duration: number) => {
      lift.value = withTiming(height, {
        duration: duration || 250,
        easing: Easing.bezier(0.38, 0.7, 0.125, 1),
      })
    }
    const show = Keyboard.addListener(
      ios ? 'keyboardWillShow' : 'keyboardDidShow',
      (event) => glide(event.endCoordinates.height, event.duration),
    )
    const hide = Keyboard.addListener(
      ios ? 'keyboardWillHide' : 'keyboardDidHide',
      (event) => glide(0, event?.duration ?? 0),
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [lift])
  return lift
}
