import * as Speech from 'expo-speech'
import { useEffect, useState } from 'react'
import { frenchVoice } from '@capi/shared/answer-reader'

/**
 * The phone's own voice (#1677), the web's `lib/voice.ts`: one that speaks
 * on the phone, or none. Android also lists voices that send the words away
 * (« fr-fr-x-frb-network »), and the words hold amounts.
 */
let own: string | null = null
let found: Promise<boolean> | null = null

type Listed = Speech.Voice & { localService?: boolean }

async function find(): Promise<boolean> {
  const voices: Listed[] = await Speech.getAvailableVoicesAsync()
  const voice = frenchVoice(
    voices.map(({ identifier, name, quality, language, localService }) => ({
      identifier,
      name:
        quality === Speech.VoiceQuality.Enhanced ? `${name} Enhanced` : name,
      lang: language,
      onDevice: localService !== false && !/network/i.test(identifier),
    })),
  )
  own = voice?.identifier ?? null
  return own !== null
}

/** Whether this phone can read French aloud by itself. */
export function useCanSpeak(): boolean {
  const [able, setAble] = useState(own !== null)
  useEffect(() => {
    let here = true
    found ??= find().catch(() => false)
    void found.then((yes) => {
      // A voice added in the iPhone's settings is found the next time.
      if (!yes) found = null
      if (here) setAble(yes)
    })
    return () => {
      here = false
    }
  }, [])
  return able
}

export function say(words: string, onEnd: () => void): void {
  if (!own) return onEnd()
  Speech.speak(words, {
    voice: own,
    onDone: onEnd,
    onStopped: onEnd,
    onError: onEnd,
  })
}

export const hush = (): void => void Speech.stop()
