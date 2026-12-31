/**
 * What the assistant (#1667) offers to ask, in the user's words: the API's
 * spec checks that it understands each of them.
 *
 * Plain TypeScript with no dependency: the API requires the compiled copy
 * (`dist/ask-capi.js`, built on install), the apps import this file.
 */
/** What its field says, in the panel and on the dashboard. */
export const ASK_CAPI = 'Demander à Capi'

/** When it is lost. */
export const ASSISTANT_STARTERS: readonly string[] = [
  'Combien j’ai dépensé ce mois-ci ?',
  'Que reste-t-il dans mon budget ?',
  'Combien coûtent mes abonnements ?',
  'Qu’est-ce que j’ai à faire ?',
]

/** One thing to ask, with the page it is about (its module) and its tile. */
export interface AssistantExample {
  readonly question: string
  /** The question on its tile, its lines cut by hand. */
  readonly label: string
  readonly page: string
  /** Its full colour (`--poster-…`, `poster…`). */
  readonly tone: 'orange' | 'yellow' | 'violet' | 'blue' | 'green' | 'pink'
  readonly drawing: 'bars' | 'ring' | 'marks' | 'curve' | 'faces' | 'rays'
}

/**
 * Before the first question (the owner, 2026-12-29): what can be asked, one
 * of each kind of answer, the one for Claude last. Drawn by `ask-mosaic`.
 */
export const ASSISTANT_EXAMPLES: readonly AssistantExample[] = [
  {
    question: 'Mes courses sur 6 mois',
    label: 'Mes courses\nsur 6 mois',
    page: '/transactions',
    tone: 'orange',
    drawing: 'bars',
  },
  {
    question: 'Que reste-t-il au budget ?',
    label: 'Que reste-t-il\nau budget\u00a0?',
    page: '/budget',
    tone: 'yellow',
    drawing: 'ring',
  },
  {
    question: 'Le prix de mes abonnements',
    label: 'Le prix de mes\nabonnements',
    page: '/subscriptions',
    tone: 'violet',
    drawing: 'marks',
  },
  {
    question: 'La courbe de mon patrimoine',
    label: 'La courbe\nde mon\npatrimoine',
    page: '/accounts',
    tone: 'blue',
    drawing: 'curve',
  },
  {
    question: 'Qui me doit de l’argent ?',
    label: 'Qui me doit\nde l’argent\u00a0?',
    page: '/owed',
    tone: 'green',
    drawing: 'faces',
  },
  {
    question: 'Où faire des économies ?',
    label: 'Où faire\ndes économies\u00a0?',
    page: '/assistants',
    tone: 'pink',
    drawing: 'rays',
  },
]

/** Longer than any question said aloud; the API refuses more. */
export const ASSISTANT_QUESTION_MAX = 200
