import { useSyncExternalStore } from 'react'
import { frenchVoice } from '@capi/shared/answer-reader'

/**
 * The device's own voice (#1677). **On the device only**: some browsers list
 * voices that send the words to their maker (Chrome's « Google français »),
 * and the words hold amounts. Without a French one of its own, a device
 * reads nothing.
 */
const speech = (): SpeechSynthesis | null =>
  typeof window === 'undefined'
    ? null
    : ((window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis ??
      null)

function ownVoice(): SpeechSynthesisVoice | null {
  const voices = speech()?.getVoices() ?? []
  return (
    frenchVoice(
      voices.map((voice) => ({
        voice,
        name: voice.name,
        lang: voice.lang,
        onDevice: voice.localService,
      })),
    )?.voice ?? null
  )
}

/** Browsers find their voices a moment after the page. */
function onVoices(listener: () => void): () => void {
  const from = speech()
  // Older Safari has the voices, not the event.
  if (!from || !('addEventListener' in from)) return () => {}
  from.addEventListener('voiceschanged', listener)
  return () => from.removeEventListener('voiceschanged', listener)
}

/** Whether this device can read French aloud by itself. */
export const useCanSpeak = (): boolean =>
  useSyncExternalStore(
    onVoices,
    () => ownVoice() !== null,
    () => false,
  )

/** Held while it speaks: Chrome forgets the end of one nobody holds. */
let speaking: SpeechSynthesisUtterance | null = null

export function say(words: string, onEnd: () => void): void {
  const voice = ownVoice()
  const from = speech()
  if (!voice || !from) return onEnd()
  const said = new SpeechSynthesisUtterance(words)
  said.voice = voice
  said.lang = voice.lang
  said.onend = onEnd
  said.onerror = onEnd
  speaking = said
  from.speak(speaking)
}

export const hush = (): void => speech()?.cancel()

/**
 * Safari on an iPhone lets a page speak by itself only once it spoke under a
 * tap: nothing is said, in the tap that asks.
 */
export function wakeVoice(): void {
  const from = speech()
  if (!from || from.speaking) return
  const silence = new SpeechSynthesisUtterance(' ')
  silence.volume = 0
  // Never the browser's default voice, even for nothing.
  silence.voice = ownVoice()
  if (silence.voice) from.speak(silence)
}
