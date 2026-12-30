import { FEEDBACK_PICTURE_MAX_BYTES } from '@capi/shared/feedback'
import type { FeedbackKind } from '@capi/shared/feedback'
import { usageScreenOf } from '@capi/shared/usage'
import Constants from 'expo-constants'
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator'
import { Dimensions, Platform } from 'react-native'
import { feedbackControllerSend } from '#/api'

/** Wide enough to read a page's words, light enough to send. */
const WIDTH = 780
const QUALITIES = [0.8, 0.65, 0.5, 0.35]
/** Four characters of base64 carry three bytes. */
const BASE64 = 4 / 3

async function lightJpeg(uri: string): Promise<string | undefined> {
  for (const compress of QUALITIES) {
    const { base64 } = await manipulateAsync(
      uri,
      [{ resize: { width: WIDTH } }],
      { compress, format: SaveFormat.JPEG, base64: true },
    )
    if (base64 && base64.length <= FEEDBACK_PICTURE_MAX_BYTES * BASE64)
      return base64
  }
  return undefined
}

/** « iOS 26.1, 393x852 »: enough to see the same page again. */
function deviceWords(): string {
  const { width, height } = Dimensions.get('window')
  const system = Platform.OS === 'ios' ? 'iOS' : Platform.OS
  const size = `${Math.round(width)}x${Math.round(height)}`
  return `${system} ${Platform.Version}, ${size}`
}

export async function sendFeedback({
  kind,
  text,
  uri = null,
  path,
}: {
  kind: FeedbackKind
  text: string
  uri?: string | null
  /** The page it is about; a missed question is about none. */
  path?: string
}): Promise<void> {
  await feedbackControllerSend({
    throwOnError: true,
    body: {
      kind,
      text: text.trim(),
      picture: uri ? await lightJpeg(uri) : undefined,
      screen: (path && usageScreenOf(path)) || undefined,
      platform: 'app',
      appVersion: Constants.expoConfig?.version,
      device: deviceWords(),
    },
  })
}
