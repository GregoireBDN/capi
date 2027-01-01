/**
 * Reading the assistant's answers aloud (#1677): one at a time, by the
 * device's own voice. The web's and the phone app's; each brings its voice.
 */

import type { ConversationReply, Turn } from './conversation'
import { subscribeDiscreet } from './discreet'
import { spokenAnswer } from './spoken-answer'
import type { SpokenReply } from './spoken-answer'

/** The words of the key and of the setting. */
export const LISTEN = {
  start: 'Écouter',
  stop: 'Arrêter la lecture',
  /** The setting, off by default: amounts are said aloud. */
  title: 'Demander à Capi',
  always: 'Lire les réponses à voix haute',
  /** Once per iPhone: nothing tells an app that it is on silent. */
  silent: 'Pas de son ? Mode silencieux',
} as const

/** What a device gives to speak with. */
export interface DeviceVoice {
  say: (words: string, onEnd: () => void) => void
  hush: () => void
}

type Read = ConversationReply & SpokenReply

export interface AnswerReader<TReply extends Read> {
  /** The turn being read, null in silence. */
  reading: () => number | null
  subscribe: (listener: () => void) => () => void
  /** Reads this answer, or stops it. */
  toggle: (turn: Turn<TReply>) => void
  /** The conversation went on: silence, then the new answer if it is to be. */
  follow: (turns: readonly Turn<TReply>[], always: boolean) => void
  stop: () => void
}

export function answerReader<TReply extends Read>({
  say,
  hush,
}: DeviceVoice): AnswerReader<TReply> {
  const listeners = new Set<() => void>()
  let reading: number | null = null
  let followed: TReply | null = null
  /** The end of what was cut short says nothing of what came after. */
  let run = 0

  function tell(id: number | null) {
    reading = id
    for (const listener of listeners) listener()
  }
  function stop() {
    if (reading === null) return
    run += 1
    hush()
    tell(null)
  }
  function start({ id, reply }: Turn<TReply>) {
    stop()
    if (!reply) return
    const mine = (run += 1)
    tell(id)
    say(spokenAnswer(reply), () => {
      if (mine === run) tell(null)
    })
  }
  return {
    reading: () => reading,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    toggle: (turn) => (reading === turn.id ? stop() : start(turn)),
    follow: (turns, always) => {
      const last = turns.at(-1)
      if (!last || last.state === 'asking') return stop()
      if (!last.reply || last.reply === followed) return
      followed = last.reply
      if (always) start(last)
    },
    stop,
  }
}

/** Silent as soon as the amounts are hidden; the returned function ends it. */
export function keepDiscreet({ stop }: { stop: () => void }): () => void {
  const off = subscribeDiscreet(stop)
  return () => {
    off()
    stop()
  }
}

/** A voice of the device, as far as choosing one goes. */
export interface SomeVoice {
  readonly name: string
  readonly lang: string
  /** It speaks on the device: the words, amounts included, never leave it. */
  readonly onDevice: boolean
}

/** The robots Apple lists among the others, in the same languages. */
const ROBOTS =
  /^(?:eddy|flo|grandma|grandpa|jacques|reed|rocko|sandy|shelley)\b/i
const GOOD = /premium|enhanced|améliorée?|natural/i

const rank = ({ name, lang }: SomeVoice): number =>
  (/^fr[-_]fr/i.test(lang) ? 2 : 0) +
  (GOOD.test(name) ? 1 : 0) -
  (ROBOTS.test(name) ? 4 : 0)

/** The best French voice that speaks on the device; null without one. */
export function frenchVoice<TVoice extends SomeVoice>(
  voices: readonly TVoice[],
): TVoice | null {
  return voices
    .filter(({ lang, onDevice }) => onDevice && /^fr\b|^fr_/i.test(lang))
    .reduce<TVoice | null>(
      (best, voice) =>
        best === null || rank(voice) > rank(best) ? voice : best,
      null,
    )
}
