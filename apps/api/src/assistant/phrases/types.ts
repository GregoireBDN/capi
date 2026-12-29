import type { IntentId } from '../intents'

/** Example phrases by request, as people say them. */
export type IntentPhrases = Partial<Record<IntentId, readonly string[]>>
