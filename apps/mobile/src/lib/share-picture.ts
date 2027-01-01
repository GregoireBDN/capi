import { isAvailableAsync, shareAsync } from 'expo-sharing'
import type { RefObject } from 'react'
import type { ViewInstance } from 'react-native'
import { captureRef } from 'react-native-view-shot'
import { haptic } from './haptics'

/**
 * A view as a PNG, handed to the phone's own share sheet: nothing leaves
 * Capi but through it. False when it could not be made.
 */
export async function sharePicture(
  picture: RefObject<ViewInstance | null>,
  { fileName, title }: { fileName: string; title: string },
): Promise<boolean> {
  try {
    const file = await captureRef(picture, {
      format: 'png',
      result: 'tmpfile',
      fileName,
    })
    if (!(await isAvailableAsync())) throw new Error('no share sheet')
    await shareAsync(file, {
      mimeType: 'image/png',
      UTI: 'public.png',
      dialogTitle: title,
    })
    return true
  } catch {
    haptic.refused()
    return false
  }
}
