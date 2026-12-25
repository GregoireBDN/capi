import { Alert, Platform } from 'react-native'
import { haptic } from './haptics'

/** The iPhone's own question before something goes. */
export function ask({
  title,
  about,
  action,
  cancel = 'Garder',
  run,
}: {
  title: string
  about: string
  /** The word on the key that does it, in red. */
  action: string
  /** The word on the key that leaves things as they are. */
  cancel?: string
  run: () => void
}) {
  haptic.key()
  // A browser has no such question: that build is for screenshots only.
  if (Platform.OS === 'web') return run()
  Alert.alert(title, about, [
    { text: cancel, style: 'cancel' },
    { text: action, style: 'destructive', onPress: run },
  ])
}
