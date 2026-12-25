import { Platform, Share } from 'react-native'

/**
 * Hands a few words to the iPhone's share sheet, where « Copier » and the
 * password manager are. Answers false when nothing could be handed over.
 */
export async function shareText(message: string): Promise<boolean> {
  // A browser build has no share sheet: that build is for screenshots only.
  if (Platform.OS === 'web') return false
  try {
    await Share.share({ message })
    return true
  } catch {
    return false
  }
}
