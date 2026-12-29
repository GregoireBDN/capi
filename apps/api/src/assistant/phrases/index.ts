import type { IntentId } from '../intents'
import { INTENT_IDS } from '../intents'
import { asides } from './asides'
import { entries } from './entries'
import { kept } from './kept'
import { money } from './money'
import { review } from './review'
import type { IntentPhrases } from './types'

export interface ExamplePhrase {
  readonly text: string
  readonly intent: IntentId
}

const ALL: IntentPhrases = {
  ...money,
  ...review,
  ...kept,
  ...entries,
  ...asides,
}

/**
 * What the assistant learned (#1668): about 900 phrases, each with its
 * request. A question is compared to them, so a badly understood phrase is
 * fixed by adding one like it here. Synthetic names and amounts only.
 */
export const EXAMPLE_PHRASES: readonly ExamplePhrase[] = INTENT_IDS.flatMap(
  (intent) => (ALL[intent] ?? []).map((text) => ({ text, intent })),
)
