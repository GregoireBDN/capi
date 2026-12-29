import { useEffect, useRef, useState } from 'react'
import { ASSISTANT_QUESTION_MAX } from '@capi/shared/ask-capi'
import { toast } from '#/lib/toast'
import { heardWords, installSpeech, newListening, speechReady } from './speech'
import type { HeardWords, Listening } from './speech'

/** Nothing was said, or the user left: nothing to tell them. */
const QUIET = new Set(['no-speech', 'aborted'])

function sayWhy(error: string): void {
  if (QUIET.has(error)) return
  toast.error(
    error === 'not-allowed'
      ? 'Micro bloqué : autorisez-le dans le navigateur'
      : 'Le micro ne répond pas',
  )
}

const wordsAfter = (before: string, results: HeardWords): string =>
  [before, heardWords(results)]
    .filter(Boolean)
    .join(' ')
    .slice(0, ASSISTANT_QUESTION_MAX)

export interface Dictation {
  /** `getting`: its voice is being downloaded, the first time only. */
  state: 'ready' | 'getting' | 'listening'
  /** Listens, or stops and keeps what was heard. */
  toggle: () => void
}

/**
 * Speaking instead of typing, on a computer whose browser understands
 * French by itself (the owner, 2026-12-29). The words go in the field as
 * they come, after what it held; they are asked like typed ones.
 */
export function useDictation({
  typed,
  onWords,
  onEnd,
}: {
  /** What the field holds when it starts to listen. */
  typed: () => string
  onWords: (words: string) => void
  onEnd: () => void
}): { dictation: Dictation | null; leave: () => void } {
  const [able, setAble] = useState(false)
  const [state, setState] = useState<Dictation['state']>('ready')
  const listening = useRef<Listening>(null)
  const here = useRef(true)

  function leave() {
    const old = listening.current
    listening.current = null
    if (!old) return
    old.onresult = null
    old.onend = null
    old.abort()
    setState('ready')
  }

  useEffect(() => {
    here.current = true
    void speechReady().then((ready) => {
      if (here.current) setAble(ready !== 'unavailable')
    })
    return () => {
      here.current = false
      listening.current?.abort()
      listening.current = null
    }
  }, [])

  async function start() {
    if ((await speechReady()) !== 'available') {
      setState('getting')
      const got = await installSpeech()
      if (!here.current) return
      setState('ready')
      if (!got) {
        toast.error('La voix ne s’est pas installée, réessayez')
        return
      }
    }
    listen()
  }

  function listen() {
    const now = here.current ? newListening() : null
    if (!now) return
    const before = typed().trim()
    now.onresult = ({ results }) => onWords(wordsAfter(before, results))
    now.onerror = ({ error }) => sayWhy(error)
    now.onend = () => {
      listening.current = null
      setState('ready')
      onEnd()
    }
    listening.current = now
    setState('listening')
    now.start()
  }

  function toggle() {
    if (state === 'getting') return
    if (listening.current) listening.current.stop()
    else void start()
  }

  return { dictation: able ? { state, toggle } : null, leave }
}
