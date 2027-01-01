import { SPOKEN } from '@capi/shared/dictation'

interface PhoneEvents {
  result: { results: readonly { transcript: string }[] }
  error: { error: string }
  end: null
}

/** The part of the iPhone's dictation used here (`lib/speech.ts`). */
export interface PhoneSpeech {
  supportsOnDeviceRecognition: () => boolean
  requestMicrophonePermissionsAsync: () => Promise<{ granted: boolean }>
  start: (options: {
    lang: string
    interimResults: boolean
    requiresOnDeviceRecognition: true
    iosTaskHint: 'dictation'
  }) => void
  stop: () => void
  abort: () => void
  setCategoryIOS: (session: {
    category: 'soloAmbient'
    categoryOptions: []
    mode: 'default'
  }) => void
  setAudioSessionActiveIOS: (
    active: false,
    options: { notifyOthersOnDeactivation: true },
  ) => void
  addListener: <TName extends keyof PhoneEvents>(
    name: TName,
    listener: (event: PhoneEvents[TName]) => void,
  ) => { remove: () => void }
}

/** French, on the iPhone or not at all; no recording is asked for. */
export const listenInFrench = (phone: PhoneSpeech): void =>
  phone.start({
    lang: SPOKEN,
    interimResults: true,
    requiresOnDeviceRecognition: true,
    iosTaskHint: 'dictation',
  })

export const microphoneAllowed = (phone: PhoneSpeech): Promise<boolean> =>
  phone
    .requestMicrophonePermissionsAsync()
    .then(({ granted }) => granted)
    .catch(() => false)

/** The sound as it was: the silent switch heeded, the music back. */
export function giveSoundBack(phone: PhoneSpeech): void {
  try {
    phone.setCategoryIOS({
      category: 'soloAmbient',
      categoryOptions: [],
      mode: 'default',
    })
    phone.setAudioSessionActiveIOS(false, { notifyOthersOnDeactivation: true })
  } catch {
    // Something else plays already: it has the sound.
  }
}
