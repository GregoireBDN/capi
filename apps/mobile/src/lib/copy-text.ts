import { setStringAsync } from 'expo-clipboard'
import { haptic } from './haptics'

/** Copies a few words, felt under the finger. Answers false when refused. */
export async function copyText(text: string): Promise<boolean> {
  const copied = await setStringAsync(text).catch(() => false)
  if (copied) haptic.done()
  else haptic.refused()
  return copied
}
