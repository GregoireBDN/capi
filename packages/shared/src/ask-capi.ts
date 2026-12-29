/**
 * What the assistant (#1667) shows before a first question, and when it is
 * lost: things to ask, in the user's words. The API's spec checks that it
 * understands each of them.
 *
 * Plain TypeScript with no dependency: the API requires the compiled copy
 * (`dist/ask-capi.js`, built on install), the apps import this file.
 */
export const ASSISTANT_STARTERS: readonly string[] = [
  'Combien j’ai dépensé ce mois-ci ?',
  'Que reste-t-il dans mon budget ?',
  'Combien coûtent mes abonnements ?',
  'Qu’est-ce que j’ai à faire ?',
]

/** Longer than any question said aloud; the API refuses more. */
export const ASSISTANT_QUESTION_MAX = 200
