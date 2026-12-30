/*
 * Réglages › Saisie automatique (#1018, #1020, redone in #1781): the words
 * of the page, of the steps the owner follows on his iPhone, one a screen,
 * and of a card's panel, the same in the web app and in the phone app
 * (#1503). Each app draws the icons and gives the colours their values. No
 * « clé » nor « adresse » on screen: the owner's everyday words only.
 */

/** A step's or a row's icon, by what it shows. */
export type SetupIcon =
  | 'zap'
  | 'card'
  | 'text'
  | 'play'
  | 'mic'
  | 'phone'
  | 'pay'
  | 'download'
  | 'image'
  | 'camera'
  | 'share'
  | 'inbox'

/** A colour of the design system, by its name in both apps. */
export type SetupTone = 'primary' | 'chart1' | 'chart2' | 'chart3' | 'chart4'

/** A gesture: a verb, then the word to tap in Raccourcis. */
export interface SetupGesture {
  verb: string
  tap: string
}

/** A signed shortcut the web app serves. */
export type ShortcutFile = 'capi' | 'image'

export interface SetupStep {
  icon: SetupIcon
  say: string
  does: readonly SetupGesture[]
  /** The lines to type in a Texte action, each one a variable. */
  lines?: readonly string[]
  /** The step installs this shortcut: its key makes the code it asks. */
  installs?: ShortcutFile
}

export type SetupGuideKey = 'apple_pay' | 'siri' | 'image'

/** One way to note a payment without typing: its card, then its steps. */
export interface SetupGuide {
  key: SetupGuideKey
  icon: SetupIcon
  tone: SetupTone
  /** Its card's name, and its steps' title. */
  title: string
  /** What the phone sends by this way (`PhoneCaptureSource`). */
  sources: readonly string[]
  steps: readonly SetupStep[]
}

/** The first step of a way: the shortcut that sends to Capi. */
const shortcutStep = (installs: ShortcutFile): SetupStep => ({
  icon: 'download',
  say:
    installs === 'capi'
      ? 'Le raccourci Capi'
      : 'Le raccourci Capi\u00a0·\u00a0capture',
  does: [],
  installs,
})

export const CAPTURE_GUIDES: readonly SetupGuide[] = [
  {
    key: 'apple_pay',
    icon: 'pay',
    tone: 'primary',
    title: 'Quand je paie',
    sources: ['apple_pay'],
    steps: [
      shortcutStep('capi'),
      {
        icon: 'zap',
        say: 'Nouvelle automatisation',
        does: [
          { verb: 'Dans Raccourcis\u00a0:', tap: 'Automatisation' },
          { verb: 'Touchez', tap: '+' },
        ],
      },
      {
        icon: 'card',
        say: 'À chaque paiement',
        does: [
          { verb: 'Choisissez', tap: 'Transaction' },
          { verb: 'Cochez', tap: 'Vos cartes' },
          { verb: 'Puis', tap: 'Exécuter immédiatement' },
        ],
      },
      {
        icon: 'text',
        say: 'Le paiement en texte',
        does: [{ verb: 'Ajoutez', tap: 'Texte' }],
        lines: ['Montant', 'Marchand', 'Carte ou pass'],
      },
      {
        icon: 'play',
        say: 'L’envoyer à Capi',
        does: [
          { verb: 'Ajoutez', tap: 'Exécuter le raccourci' },
          { verb: 'Choisissez', tap: 'Capi' },
        ],
      },
    ],
  },
  {
    key: 'siri',
    icon: 'mic',
    tone: 'chart4',
    title: 'En le disant',
    sources: ['dictation'],
    steps: [
      shortcutStep('capi'),
      {
        icon: 'mic',
        say: 'Siri',
        does: [
          { verb: 'Dites', tap: '«\u00a0Dis Siri, Capi\u00a0»' },
          { verb: 'Puis', tap: '8 € café' },
        ],
      },
      {
        icon: 'phone',
        say: 'Bouton Action',
        does: [
          { verb: 'Dans Réglages\u00a0:', tap: 'Raccourci' },
          { verb: 'Choisissez', tap: 'Capi' },
        ],
      },
    ],
  },
  {
    key: 'image',
    icon: 'camera',
    tone: 'chart2',
    title: 'Avec une photo',
    sources: ['screenshot', 'photo'],
    steps: [
      shortcutStep('image'),
      {
        icon: 'image',
        say: 'Une image',
        does: [
          { verb: 'L’app de la banque\u00a0:', tap: 'Capture d’écran' },
          { verb: 'Ou le ticket\u00a0:', tap: 'Photo' },
        ],
      },
      {
        icon: 'share',
        say: 'La partager',
        does: [
          { verb: 'Touchez', tap: 'Partager' },
          { verb: 'Choisissez', tap: 'Capi\u00a0·\u00a0capture' },
        ],
      },
      {
        icon: 'inbox',
        say: 'Vérifier',
        does: [{ verb: 'Ils attendent dans', tap: 'À confirmer' }],
      },
    ],
  },
]

export const captureGuide = (key: string | undefined) =>
  CAPTURE_GUIDES.find((guide) => guide.key === key)

/** The page's other words. */
export const CAPTURE_WORDS = {
  title: 'Saisie automatique',
  cards: 'Mes cartes',
  /** Before the words of a Texte action. */
  inside: 'Dedans',
  install: 'Installer',
  back: 'Retour',
  next: 'Suivant',
  openShortcuts: 'Ouvrir Raccourcis',
  works: 'Activé',
  toDo: 'À faire',
  cardAccount: 'Le compte de cette carte',
  forget: 'Oublier la carte',
  moved: 'Carte déplacée',
  forgotten: 'Carte oubliée',
} as const

/**
 * Whether a way works (#1781): Capi received at least one payment by it
 * (`GET /api/capture/ways`). Following the steps is not enough to tick it.
 */
export const wayWorks = (guide: SetupGuide, used: readonly string[]) =>
  guide.sources.some((source) => used.includes(source))

/** The page's big figure: how many ways work, of how many. */
export function waysCount(used: readonly string[]) {
  return {
    done: CAPTURE_GUIDES.filter((guide) => wayWorks(guide, used)).length,
    of: CAPTURE_GUIDES.length,
  }
}

/** The way a computer shows first: the first that does not work yet. */
export const firstWayToDo = (used: readonly string[]): SetupGuide =>
  CAPTURE_GUIDES.find((guide) => !wayWorks(guide, used)) ?? CAPTURE_GUIDES[0]

/** What a screen reader hears for a step: everything it holds, in order. */
export const stepHeard = (step: SetupStep, at: number, of: number) =>
  [
    `Étape ${at + 1} sur ${of}\u00a0: ${step.say}`,
    ...step.does.map(({ verb, tap }) => `${verb} ${tap}`),
    ...(step.lines ? [`${CAPTURE_WORDS.inside} ${step.lines.join(', ')}`] : []),
  ].join(', ')

/** The app that holds the shortcuts and the automations, on an iPhone. */
export const SHORTCUTS_APP = 'shortcuts://'

/** The signed shortcuts the web app serves (#1018, #1020). */
export const SHORTCUT_FILES = {
  capi: '/shortcuts/Capi.shortcut',
  image: '/shortcuts/Capi-capture.shortcut',
} as const
