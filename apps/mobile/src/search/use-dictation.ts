import { useEffect, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { haptic } from '#/lib/haptics'
import { phoneSpeech } from '#/lib/speech'
import { toastFailed } from '#/ui/Toast'
import { phoneDictation } from './dictation'

/** One for the phone, as its microphone. */
const phone =
  phoneSpeech &&
  phoneDictation(phoneSpeech, (why) => {
    haptic.refused()
    toastFailed(why)
  })

const nothing = () => () => undefined
const none = () => 'none' as const

export interface Dictation {
  listens: boolean
  /** Listens, or stops and keeps what was heard. */
  toggle: () => void
}

/**
 * Speaking instead of typing (#1678), the web's `useDictation`: null in Expo
 * Go and on a phone without French of its own. Silent as soon as the panel
 * closes or the app is left.
 */
export function useDictation({
  typed,
  onWords,
}: {
  typed: string
  onWords: (words: string) => void
}): { dictation: Dictation | null; leave: () => void } {
  const state = useSyncExternalStore(
    phone?.subscribe ?? nothing,
    phone?.state ?? none,
  )
  useEffect(() => {
    if (!phone) return
    phone.look()
    const app = AppState.addEventListener('change', (now) => {
      if (now === 'background') phone.leave()
    })
    return () => {
      app.remove()
      phone.leave()
    }
  }, [])
  const leave = () => phone?.leave()
  if (!phone || state === 'none') return { dictation: null, leave }
  return {
    dictation: {
      listens: state === 'listening',
      toggle: () => phone.toggle({ before: typed, onWords }),
    },
    leave,
  }
}
