/**
 * The words of a question as Capi read them (#1711, the owner's choice): the
 * account and the days stand out in the user's bubble, a tap changes them,
 * and what the answer leaves out is struck through. The web's and the app's.
 */

import { saidBy } from './conversation'
import type {
  Asking,
  Changeable,
  ConversationReply,
  Turn,
} from './conversation'
import type { LearntWord } from './own-words'

/** A run of the question: plain words when `part` is not there. */
export interface Piece {
  readonly text: string
  readonly part?: Changeable | 'unused'
  /** Left out, and the user can say what it is (#1712). */
  readonly learnable?: boolean
}

const LETTER = /[\p{L}\p{N}]/u

/** Where whole words stand in a text: « pro », never the one of « promo ». */
function placeOf(text: string, words: string): number {
  for (
    let at = text.indexOf(words);
    words !== '' && at !== -1;
    at = text.indexOf(words, at + 1)
  )
    if (
      !LETTER.test(text.charAt(at - 1)) &&
      !LETTER.test(text.charAt(at + words.length))
    )
      return at
  return -1
}

/** The user's bubble, cut where its words were read. */
export function piecesOf<TReply extends ConversationReply>(
  turn: Turn<TReply>,
): Piece[] {
  const text = saidBy(turn)
  const read = turn.reply?.read
  if (!read) return [{ text }]
  const { account, period, unused, unknown } = read
  const found = [
    {
      part: 'account' as const,
      said: account?.said ?? '',
      now: turn.instead?.account?.words,
    },
    {
      part: 'period' as const,
      said: period?.said ?? '',
      now: turn.instead?.period?.words,
    },
    ...unused.map((said) => ({ part: 'unused' as const, said, now: said })),
  ]
    .map((one) => ({ ...one, at: placeOf(text, one.said) }))
    .filter(({ at }) => at !== -1)
    .sort((a, b) => a.at - b.at)

  const pieces: Piece[] = []
  let done = 0
  for (const { part, said, now, at } of found) {
    if (at < done) continue
    pieces.push({ text: text.slice(done, at) })
    const learnable =
      part === 'unused' && unknown !== null && said.endsWith(unknown)
    pieces.push({ text: now ?? said, part, ...(learnable && { learnable }) })
    done = at + said.length
  }
  pieces.push({ text: text.slice(done) })
  return pieces.filter((piece) => piece.text !== '')
}

/** What can take the place of a word: a name on a key, and what it asks. */
export function changesOf<TReply extends ConversationReply>(
  { question, choice, learnt, instead, reply }: Turn<TReply>,
  part: Changeable,
): { name: string; asking: Asking<TReply> }[] {
  return (reply?.read[part]?.others ?? []).map((other) => ({
    name: other.name,
    asking: {
      question,
      choice,
      learnt,
      instead: { ...instead, [part]: other },
    },
  }))
}

/** What a screen reader says of the words left out. */
export const leftOutWords = (unused: readonly string[]): string | null =>
  unused.length > 0
    ? `Sans ${unused.map((words) => `« ${words} »`).join(' ni ')}`
    : null

/** The same question, once what a word of it names is said or forgotten. */
export function askedAfter<TReply extends ConversationReply>(
  { question, choice, instead }: Turn<TReply>,
  learnt: LearntWord | null,
): Asking<TReply> {
  return { question, choice, instead, learnt }
}
