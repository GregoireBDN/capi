import * as Haptics from 'expo-haptics'
import { Platform } from 'react-native'

/**
 * One feel per meaning, so the hand learns them: a tick when a choice
 * changes, a tap when something opens, two knocks for done, three for no.
 */
const on = Platform.OS !== 'web'
const quiet = (play: () => Promise<void>) => () => {
  if (on) void play().catch(() => undefined)
}

export const haptic = {
  /** A choice moved: category, day, account, a point of the curve. */
  choice: quiet(() => Haptics.selectionAsync()),
  /** Something opens or a step turns. */
  open: quiet(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** A small key: ‹, a switch, pulling to refresh. */
  key: quiet(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  done: quiet(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  ),
  refused: quiet(() =>
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  ),
}
