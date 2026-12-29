import type { IntentId } from './intents'
import { EXAMPLE_PHRASES } from './phrases'
import { compareByWords } from './words'

/** How the examples close to a question vote for its request. */
interface Vote {
  /** How many of the closest examples vote. */
  readonly voters: number
  /** How much more a closer example counts. */
  readonly sharpness: number
  /** The share of the votes from which one request is sure, then likely. */
  readonly sureFrom: number
  readonly likelyFrom: number
}

/**
 * - `sure`: answered;
 * - `likely`: answered, the other `choices` offered beside;
 * - `lost`: the choices alone, rather than an answer beside the question.
 */
export type Confidence = 'sure' | 'likely' | 'lost'

/**
 * `voters` and `sharpness` were chosen with the weights of `words.ts`, on the
 * example phrases alone; the two shares on the exam (2026-12-29): sure
 * and wrong 4 times in 100, no answer at all 2 times in 10.
 */
const WORDS_VOTE: Vote = {
  voters: 16,
  sharpness: 6,
  sureFrom: 0.45,
  likelyFrom: 0.3,
}

/** Offered when the assistant is not sure. */
export const CHOICES = 3

export interface Recognised {
  /** The most likely request; null when nothing said looks like an example. */
  readonly intent: IntentId | null
  readonly confidence: Confidence
  /** The likely requests, the most likely first, `CHOICES` at most. */
  readonly choices: readonly IntentId[]
}

/** The request a question asks for, from how close it is to each example. */
export function electIntent(
  closeness: readonly number[],
  { voters, sharpness, sureFrom, likelyFrom }: Vote,
): Recognised {
  const closest = closeness
    .map((close, at) => ({ close, intent: EXAMPLE_PHRASES[at].intent }))
    .filter(({ close }) => close > 0)
    .sort((a, b) => b.close - a.close)
    .slice(0, voters)
  const votes = new Map<IntentId, number>()
  let total = 0
  for (const { close, intent } of closest) {
    const vote = Math.exp(sharpness * close)
    votes.set(intent, (votes.get(intent) ?? 0) + vote)
    total += vote
  }
  const ranked = [...votes].sort(([, a], [, b]) => b - a)
  const share = ranked.length > 0 ? ranked[0][1] / total : 0
  const likely = share >= likelyFrom ? 'likely' : 'lost'
  return {
    intent: ranked[0]?.[0] ?? null,
    confidence: share >= sureFrom ? 'sure' : likely,
    choices: ranked.slice(0, CHOICES).map(([intent]) => intent),
  }
}

let byWords: ((text: string) => number[]) | undefined

/** The request a question asks for, by its words alone: no engine needed. */
export function recogniseByWords(question: string): Recognised {
  byWords ??= compareByWords(EXAMPLE_PHRASES.map(({ text }) => text))
  return electIntent(byWords(question), WORDS_VOTE)
}
