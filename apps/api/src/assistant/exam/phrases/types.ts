import type { IntentId } from '../../intents'

/** A phrase the assistant has never seen, and its right answers. */
export interface ExamPhrase {
  readonly text: string
  readonly expected: readonly IntentId[]
}
