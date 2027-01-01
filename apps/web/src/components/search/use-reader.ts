import { useEffect, useState, useSyncExternalStore } from 'react'
import { answerReader, keepDiscreet, LISTEN } from '@capi/shared/answer-reader'
import type { AssistantReplyDto } from '#/api/types.gen'
import { detectBrowser } from '#/lib/pwa/browser'
import { firstListen, useReadsAloud } from '#/lib/read-aloud'
import { toast } from '#/lib/toast'
import { hush, say, useCanSpeak, wakeVoice } from '#/lib/voice'
import type { CapiTurn } from './use-conversation'

/** What the bubbles need to be heard. */
export interface Reading {
  /** The turn being read. */
  id: number | null
  toggle: (turn: CapiTurn) => void
}

/** An iPhone on silent says nothing, and no page can know it: said once. */
function tellSilent(): void {
  const { userAgent, platform, maxTouchPoints } = navigator
  const { browser } = detectBrowser(userAgent, platform, maxTouchPoints)
  if (browser === 'ios' && firstListen()) toast.info(LISTEN.silent)
}

/** The answers read aloud (#1677); `reading` is null without a voice. */
export function useReader(
  turns: readonly CapiTurn[],
  /** The microphone is open: it would hear the voice. */
  listening: boolean,
): {
  reading: Reading | null
  /** In the tap that asks, for an answer read by itself. */
  wake: () => void
} {
  const able = useCanSpeak()
  const always = useReadsAloud()
  const [reader] = useState(() =>
    answerReader<AssistantReplyDto>({
      say: (words, onEnd) => {
        tellSilent()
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
    // A page left without closing the panel would go on speaking.
    window.addEventListener('pagehide', reader.stop)
    return () => window.removeEventListener('pagehide', reader.stop)
  }, [reader])
  useEffect(() => {
    if (listening) reader.stop()
  }, [reader, listening])
  useEffect(
    () => reader.follow(turns, able && always),
    [reader, turns, able, always],
  )
  return {
    reading: able ? { id, toggle: reader.toggle } : null,
    wake: () => {
      if (able && always) wakeVoice()
    },
  }
}
