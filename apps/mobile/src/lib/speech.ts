import { requireOptionalNativeModule } from 'expo'
import { Platform } from 'react-native'
import type { PhoneSpeech } from './phone-speech'

/**
 * The iPhone's own dictation (#1678), from `expo-speech-recognition`. Its
 * JavaScript is never imported: it throws where its native part is missing,
 * and in a browser it would hand over one that sends the sound away. So null
 * in Expo Go and in the browser build; Android keeps its keyboard's.
 */
export const phoneSpeech: PhoneSpeech | null =
  Platform.OS === 'ios'
    ? requireOptionalNativeModule<PhoneSpeech>('ExpoSpeechRecognition')
    : null
