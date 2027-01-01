import {
  DEMO_ENVELOPE,
  DEMO_LAST_MONTH,
  DEMO_PAST_MONTH,
  DEMO_SHARED,
  DEMO_STATEMENT,
} from './guided-demo-figures'
import { DEMO_CHATS, DEMO_LETTER_MS } from './guided-demo-words'
import type { DemoChat } from './guided-demo-words'

/**
 * The guided demo (#1913, the owner's « Petit téléphone sur fond bleu »,
 * 2027-01-01): gestures of Capi that play one after the other by
 * themselves, made by a finger on a phone and by a mouse on a computer;
 * « Suivant » passes one. What each step says and does is written here
 * once: a list of beats the web and the phone app play on pages they draw
 * themselves from a `DemoScene`.
 */

/** What is drawn in the demo, and what holds the gesture. */
export type DemoDevice = 'phone' | 'computer'

/** How wide Capi is drawn on each, before it is made small. */
export const DEMO_WIDTHS = { phone: 390, computer: 1180 } as const
/** Under that height, the pages are drawn tighter. */
export const DEMO_TIGHT = 640

export type DemoPage =
  | 'statements'
  | 'sorted'
  | 'home'
  | 'assistant'
  | 'budget'
  | 'envelopes'
  | 'operations'
  | 'menu'
  | 'owed'
  | 'worth'

export type DemoPanel = 'files' | 'ask' | 'category' | 'share'

/** What the finger goes to: each app knows where it drew it. */
export type DemoTarget =
  | `nav-${'home' | 'operations' | 'menu' | 'owed' | 'worth'}`
  | `month-${number}`
  | 'add'
  | 'file'
  | 'drop'
  | 'ask'
  | 'send'
  | 'bakery'
  | 'pick'
  | 'pizzeria'
  | 'for-someone'
  | 'friend'
  | 'save'

/** All that is on the demo's screen at one moment. */
export interface DemoScene {
  page: DemoPage
  /** The panel last opened: still drawn while it closes. */
  panel: DemoPanel | null
  open: boolean
  /** The statement dragged by the mouse: on the page, held, over its place. */
  file: 'waiting' | 'held' | 'over' | 'given'
  /** How many operations were read, how many are listed, then sorted. */
  read: number
  listed: number
  sorted: number
  /** The dashboard's bars are full, and its amounts counted. */
  filled: boolean
  /** The conversation shown, how many of its bubbles, and what is typed. */
  chat: DemoChat
  said: number
  typed: string | null
  /** The three dots before an answer. */
  thinking: boolean
  /** What the assistant made is in Capi. */
  made: boolean
  /** One only watches: the finger or the mouse has left. */
  handless: boolean
  /** How many months the envelope was filled. */
  months: number
  /** « Courses » chosen for the baker, then how many of its lines have it. */
  picked: boolean
  fixed: number
  /** « C'est retenu » is said. */
  kept: boolean
  /** The pizzeria was paid for someone, then for whom. */
  forSomeone: boolean
  friend: boolean
  owedCents: number
  /** The month shown on the worth's curve. */
  month: number
}

export const FIRST_SCENE: DemoScene = {
  page: 'statements',
  panel: null,
  open: false,
  file: 'waiting',
  read: 0,
  listed: 0,
  sorted: 0,
  filled: false,
  chat: 'capi',
  said: 0,
  typed: null,
  thinking: false,
  made: false,
  handless: false,
  months: 0,
  picked: false,
  fixed: 0,
  kept: false,
  forSomeone: false,
  friend: false,
  owedCents: 0,
  month: DEMO_LAST_MONTH,
}

/** One thing done at once, then `ms` before the next. */
export interface DemoBeat {
  ms: number
  /** The finger goes there, in `ms`. */
  to?: DemoTarget
  /** At an even pace: it slides along something. */
  steady?: boolean
  /** The finger touches, or lifts. */
  press?: boolean
  /** What changes on the screen. */
  set?: Partial<DemoScene>
}

const wait = (ms: number): DemoBeat => ({ ms })
const change = (set: Partial<DemoScene>, ms: number): DemoBeat => ({ ms, set })

/** The finger goes to `to` and touches it; `set` is what that changes. */
const tap = (to: DemoTarget, set: Partial<DemoScene>, ms = 700): DemoBeat[] => [
  { ms, to },
  { ms: 90 },
  { ms: 170, press: true },
  { ms: 130, press: false, set },
]
/** A touch that opens a panel, seen before the next gesture. */
const opens = (to: DemoTarget, panel: DemoPanel): DemoBeat[] => [
  ...tap(to, { panel, open: true }),
  wait(430),
]
/** A touch that leads to a page. */
const leads = (to: DemoTarget, page: DemoPage): DemoBeat[] => [
  ...tap(to, { page }),
  wait(400),
]

/** The operations read, listed one after the other, then sorted. */
const READING: DemoBeat[] = [
  change({ page: 'sorted' }, 60),
  ...[1, 2, 3, 4].map((listed) =>
    change({ read: DEMO_STATEMENT.read, listed }, 220),
  ),
  ...[1, 2, 3, 4].map((sorted) => change({ sorted }, 240)),
  wait(250),
]

/**
 * A question typed and sent, then its answer, left to be read. What the
 * assistant says it thinks of has the time to be read too.
 */
const asks = (chat: DemoChat, at: number, read: number): DemoBeat[] => {
  const bubble = DEMO_CHATS[chat][at]
  const typed = bubble.by === 'me' ? bubble.text : ''
  const answer = DEMO_CHATS[chat][at + 1]
  const thinks = answer.by === 'assistant' && answer.thinks !== undefined
  return [
    change({ typed }, typed.length * DEMO_LETTER_MS + 250),
    ...tap(
      'send',
      { typed: null, said: at + 1, thinking: true },
      at === 0 ? 450 : 200,
    ),
    wait(thinks ? 1300 : 400),
    change({ thinking: false, said: at + 2 }, read),
  ]
}

const onPhone = (device: DemoDevice) => device === 'phone'

/**
 * An assistant makes something in Capi, once one agrees: seen beside the
 * conversation on a computer, on its page on a phone.
 */
const makes = (
  chat: DemoChat,
  page: DemoPage,
  device: DemoDevice,
): DemoBeat[] => [
  wait(400),
  ...asks(chat, 0, 2000),
  ...asks(chat, 2, 1200),
  change({ handless: true, ...(onPhone(device) && { page }) }, 450),
]

/** Back along the curve to a month, a stop, then to today. */
const months = (from: number, to: number, ms: number): DemoBeat[] => {
  const way = Math.sign(to - from)
  return Array.from({ length: Math.abs(to - from) }, (_, at) => {
    const month = from + way * (at + 1)
    return { ms, to: `month-${month}`, steady: true, set: { month } }
  })
}

/** What one step shows first and what it then plays, on a phone or not. */
type Of<T> = (device: DemoDevice) => T

export interface DemoStep {
  title: string
  line: Of<string>
  first: Of<Partial<DemoScene>>
  beats: Of<DemoBeat[]>
}

/** The seven gestures, in the order someone new meets them. */
export const DEMO_STEPS: readonly DemoStep[] = [
  {
    title: 'Donne ton relevé.',
    line: () => 'Capi range tout : tu vois où part ton argent.',
    first: () => ({}),
    beats: (device) => [
      wait(500),
      ...(onPhone(device)
        ? [...opens('add', 'files'), ...tap('file', { open: false }), wait(250)]
        : [
            { ms: 800, to: 'file' } as const,
            { ms: 200, press: true, set: { file: 'held' } } as const,
            { ms: 1000, to: 'drop' } as const,
            change({ file: 'over' }, 200),
            { ms: 250, press: false, set: { file: 'given' } } as const,
          ]),
      ...READING,
      ...leads('nav-home', 'home'),
      change({ filled: true }, 1400),
    ],
  },
  {
    title: 'Pose ta question.',
    line: () => 'Capi répond avec tes vrais chiffres.',
    first: () => ({ page: 'home', filled: true }),
    beats: () => [
      wait(400),
      ...opens('ask', 'ask'),
      wait(400),
      ...asks('capi', 0, 1600),
      ...asks('capi', 2, 1500),
    ],
  },
  {
    title: 'Parle à ton IA.',
    line: () => 'Reliée à Capi, elle écrit ton budget pour toi.',
    first: () => ({ page: 'assistant', chat: 'budget' }),
    beats: (device) => [
      ...makes('budget', 'budget', device),
      change({ made: true }, 1500),
    ],
  },
  {
    title: 'Prépare un voyage.',
    line: () => 'Elle pense à tout, puis l’enregistre dans Capi.',
    first: () => ({ page: 'assistant', chat: 'project' }),
    beats: (device) => [
      ...makes('project', 'envelopes', device),
      // Empty first, then a month after the other: one sees why it fills.
      change({ made: true }, 1100),
      ...DEMO_ENVELOPE.months.map((_, at) => change({ months: at + 1 }, 440)),
    ],
  },
  {
    title: 'Corrige une fois.',
    line: () => 'Capi s’en souvient pour toutes les autres.',
    first: () => ({ page: 'home', filled: true }),
    beats: () => [
      wait(400),
      ...leads('nav-operations', 'operations'),
      ...opens('bakery', 'category'),
      ...tap('pick', { picked: true }),
      wait(350),
      change({ open: false, fixed: 1 }, 1000),
      change({ fixed: 2 }, 280),
      change({ fixed: 3, kept: true }, 1100),
    ],
  },
  {
    title: 'Partage une dépense.',
    line: () => 'Capi retient qui te doit quoi.',
    first: () => ({ page: 'operations', fixed: 3 }),
    beats: (device) => [
      wait(500),
      ...opens('pizzeria', 'share'),
      ...tap('for-someone', { forSomeone: true }),
      wait(450),
      ...tap('friend', { friend: true }),
      wait(650),
      ...tap('save', { open: false }),
      wait(350),
      ...(onPhone(device) ? leads('nav-menu', 'menu') : []),
      ...leads('nav-owed', 'owed'),
      change({ owedCents: DEMO_SHARED.partCents }, 1200),
    ],
  },
  {
    title: 'Tout ton argent réuni.',
    line: (device) =>
      `${onPhone(device) ? 'Glisse' : 'Passe la souris'} sur la courbe pour remonter le temps.`,
    first: (device) =>
      onPhone(device)
        ? { page: 'menu' }
        : { page: 'owed', owedCents: DEMO_SHARED.partCents },
    beats: (device) => [
      wait(500),
      ...leads('nav-worth', 'worth'),
      wait(250),
      { ms: 700, to: `month-${DEMO_LAST_MONTH}` },
      // The mouse only goes over the curve: nothing is pressed.
      { ms: 150, press: onPhone(device) },
      ...months(DEMO_LAST_MONTH, DEMO_PAST_MONTH, 150),
      wait(600),
      ...months(DEMO_PAST_MONTH, DEMO_LAST_MONTH, 90),
      { ms: 300, press: false },
    ],
  },
]

/**
 * The two keys under the demo (the owner, 2027-01-01): one passes the demo
 * alone, where « Passer », in the welcome's bar, leaves all of it.
 */
export const DEMO_KEYS = {
  leave: 'Passer la démo',
  next: 'Suivant',
} as const

/** The last screen: what to do now that one knows. */
export const DEMO_END = {
  title: 'À toi',
  line: 'Tu sais t’en servir.\nIl manque juste tes chiffres.',
  mine: 'Commencer',
  again: 'Revoir la démo',
  /** Capi whole, full of example figures (#1538). */
  free: 'Me promener dans l’exemple',
} as const

/** How long the counted figures take to reach their value. */
export const DEMO_COUNTS = {
  read: 1600,
  spent: 1100,
  owed: 800,
  answer: 700,
} as const

/** The gesture's end is left to be looked at, before the next one plays. */
const REST: DemoBeat = { ms: 1400, set: { handless: true } }

/** All that a step plays, from its opening to the next one's. */
export const demoBeats = (step: number, device: DemoDevice): DemoBeat[] => [
  ...DEMO_STEPS[step].beats(device),
  REST,
]

/** How long a step plays: the time its part of the top bar fills in. */
export const demoLasts = (step: number, device: DemoDevice): number =>
  demoBeats(step, device).reduce((sum, { ms }) => sum + ms, 0)
