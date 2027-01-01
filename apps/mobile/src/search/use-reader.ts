import { useEffect, useState, useSyncExternalStore } from 'react'
import { AccessibilityInfo, AppState, Platform } from 'react-native'
import { answerReader, keepDiscreet, LISTEN } from '@capi/shared/answer-reader'
import type { AssistantReplyDto } from '#/api/types.gen'
import { firstListen, readsAloud } from '#/lib/device'
import { hush, say, useCanSpeak } from '#/lib/voice'
import { toast } from '#/ui/Toast'
import type { CapiTurn } from './use-conversation'

/** What the bubbles need to be heard. */
export interface Reading {
  /** The turn being read. */
  id: number | null
  toggle: (turn: CapiTurn) => void
}

/** VoiceOver says each answer already: never two voices at once. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false)
  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(setOn)
    const heard = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      setOn,
    )
    return () => heard.remove()
  }, [])
  return on
}

/**
 * The answers read aloud (#1677), the web's `useReader`; null without a
 * voice. Silent as soon as the panel closes or the app is left.
 */
export function useReader(
  turns: readonly CapiTurn[],
  /** The microphone is open: it would hear the voice. */
  listening: boolean,
): Reading | null {
  const able = useCanSpeak()
  const screenReader = useScreenReader()
  const [always] = useState(readsAloud)
  const [reader] = useState(() =>
    answerReader<AssistantReplyDto>({
      say: (words, onEnd) => {
        // An iPhone on silent says nothing, and no app can know it.
        if (Platform.OS === 'ios' && firstListen())
          toast({ text: LISTEN.silent, tone: 'info' })
        say(words, onEnd)
      },
      hush,
    }),
  )
  const id = useSyncExternalStore(
    reader.subscribe,
    reader.reading,
    reader.reading,
  )
  useEffect(() => keepDiscreet(reader), [reader])
  useEffect(() => {
    const state = AppState.addEventListener('change', (now) => {
      if (now === 'background') reader.stop()
    })
    return () => state.remove()
  }, [reader])
  useEffect(() => {
    if (listening) reader.stop()
  }, [reader, listening])
  useEffect(
    () => reader.follow(turns, able && always && !screenReader),
    [reader, turns, able, always, screenReader],
  )
  return able ? { id, toggle: reader.toggle } : null
}
