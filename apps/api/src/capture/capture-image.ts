import type { CaptureSource } from '#/database/schema'
import { looksLikeReceipt, readReceipt } from './capture-receipt'
import { type ImageReading, readBankScreen } from './capture-screen'

/** What the share-sheet shortcut sends: where the image came from. */
export type ImageSource = Extract<CaptureSource, 'screenshot' | 'photo'>

/**
 * Reads the text iOS extracted from an image (#1020): a receipt (a photo,
 * or any text with a total) gives one payment; a bank app screen gives one
 * per operation. The lines are noted with the source the text proved.
 */
export function readImageText(
  text: string,
  sent: ImageSource,
  today: string,
): ImageReading & { source: ImageSource } {
  if (sent === 'photo' || looksLikeReceipt(text)) {
    return { ...readReceipt(text, today), source: 'photo' }
  }
  return { ...readBankScreen(text, today), source: 'screenshot' }
}
