import { isQuiet, wordsAfter } from '@capi/shared/dictation'
import {
  giveSoundBack,
  listenInFrench,
  microphoneAllowed,
} from '#/lib/phone-speech'
import type { PhoneSpeech } from '#/lib/phone-speech'

/** Why it does not listen, in words. */
export const DEAF = {
  denied: 'Micro bloqué : autorise-le dans Réglages',
  off: 'Active « Dictée » dans Réglages › Général › Clavier',
  noFrench: 'Cet iPhone ne comprend pas le français sans Internet',
  other: 'Le micro ne répond pas',
} as const

function whyDeaf(error: string): string {
  if (error === 'service-not-allowed') return DEAF.off
  // The microphone was allowed just before: its French is what is missing.
  if (error === 'not-allowed' || error === 'language-not-supported')
    return DEAF.noFrench
  return DEAF.other
}

export type DictationState = 'ready' | 'listening' | 'none'

/** The state, and who is told when it changes. */
function told() {
  let state: DictationState = 'none'
  const listeners = new Set<() => void>()
  return {
    state: () => state,
    become: (next: DictationState) => {
      if (state === next) return
      state = next
      for (const listener of listeners) listener()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

interface Hearing {
  /** What the field held when the key was pressed. */
  before: string
  onWords: (words: string) => void
}

/**
 * One question to hear at a time (#1678), written as it is said. **On the
 * iPhone only** (`requiresOnDeviceRecognition`): without its French, the key
 * goes, nothing is ever sent to Apple instead. No sound is kept: no
 * recording is asked for. It ends by itself at a silence.
 */
export function phoneDictation(
  phone: PhoneSpeech,
  tell: (why: string) => void,
) {
  const { state, become, subscribe } = told()
  let now: Hearing | null = null
  /** From the iPhone told to listen to its `end`: its microphone is its own. */
  let open = false
  function done() {
    now = null
    if (state() === 'listening') become('ready')
  }

  function sayWhy(error: string) {
    if (isQuiet(error)) return
    const why = whyDeaf(error)
    tell(why)
    if (why !== DEAF.noFrench) return
    now = null
    become('none')
  }

  phone.addListener('result', ({ results }) => {
    // The last one can be empty: what was heard stays.
    const words = results.at(0)?.transcript.trim()
    if (now && words) now.onWords(wordsAfter(now.before, [words]))
  })
  phone.addListener('error', ({ error }) => {
    if (now) sayWhy(error)
  })
  phone.addListener('end', () => {
    open = false
    giveSoundBack(phone)
    done()
  })

  async function start(hearing: Hearing) {
    now = hearing
    become('listening')
    const allowed = await microphoneAllowed(phone)
    // Left while the iPhone was asking.
    if (now !== hearing) return
    if (!allowed) {
      done()
      return tell(DEAF.denied)
    }
    open = true
    listenInFrench(phone)
  }

  return {
    state,
    subscribe,
    /** When the panel opens: its French may have come, or gone, since. */
    look: () => {
      if (now) return
      become(phone.supportsOnDeviceRecognition() ? 'ready' : 'none')
    },
    /** Listens, or stops and keeps what was heard. */
    toggle: (hearing: Hearing) => {
      if (now) {
        if (open) phone.stop()
      } else if (state() === 'ready' && !open) void start(hearing)
    },
    /** Stops at once, and drops what was still being heard. */
    leave: () => {
      if (!now) return
      done()
      if (open) phone.abort()
    },
  }
}
