/**
 * What the assistant (#1667) offers to ask, in the user's words: the API's
 * spec checks that it understands each of them.
 *
 * Plain TypeScript with no dependency: the API requires the compiled copy
 * (`dist/ask-capi.js`, built on install), the apps import this file.
 */
/** When it is lost. */
export const ASSISTANT_STARTERS: readonly string[] = [
  'Combien j’ai dépensé ce mois-ci ?',
  'Que reste-t-il dans mon budget ?',
  'Combien coûtent mes abonnements ?',
  'Qu’est-ce que j’ai à faire ?',
]

/** One thing to ask, with the page it is about: its icon, its module. */
export interface AssistantExample {
  readonly question: string
  readonly page: string
  /** One of the eight colours of the charts (`--chart-1`, `chart1`). */
  readonly hue: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
}

/**
 * Before the first question (the owner, 2026-12-29): what can be asked, one
 * of each kind of answer, the one for Claude last.
 */
export const ASSISTANT_EXAMPLES: readonly AssistantExample[] = [
  { question: 'Mes courses sur 6 mois', page: '/transactions', hue: 2 },
  { question: 'Que reste-t-il au budget\u00a0?', page: '/budget', hue: 4 },
  { question: 'Le prix de mes abonnements', page: '/subscriptions', hue: 7 },
  { question: 'La courbe de mon patrimoine', page: '/accounts', hue: 1 },
  { question: 'Qui me doit de l’argent\u00a0?', page: '/owed', hue: 3 },
  { question: 'Où faire des économies\u00a0?', page: '/assistants', hue: 5 },
]

/** Longer than any question said aloud; the API refuses more. */
export const ASSISTANT_QUESTION_MAX = 200
