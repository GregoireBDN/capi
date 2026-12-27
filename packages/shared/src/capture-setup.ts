/*
 * Réglages › Saisie automatique (#1018, #1020): the words of the page, of
 * the steps the owner follows on his iPhone and of a card's panel, the same
 * in the web app and in the phone app (#1503). Each app draws the icons and
 * gives the colours their values.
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
  | 'key'
  | 'image'
  | 'share'
  | 'inbox'

/** A colour of the design system, by its name in both apps. */
export type SetupTone = 'primary' | 'chart1' | 'chart2' | 'chart3' | 'chart4'

/** A gesture: a verb, then the word to tap in Raccourcis. */
export interface SetupGesture {
  verb: string
  tap: string
}

export interface SetupStep {
  icon: SetupIcon
  tone: SetupTone
  say: string
  does: readonly SetupGesture[]
  /** The lines to type in a Texte action, each one a variable. */
  lines?: readonly string[]
}

export type SetupGuideKey = 'apple_pay' | 'siri' | 'image'

/** One thing to set up on the iPhone: its row on the page, then its steps. */
export interface SetupGuide {
  key: SetupGuideKey
  icon: SetupIcon
  tone: SetupTone
  /** Its row's name, and its panel's. */
  title: string
  /** Under the name, on its row. */
  subtitle: string
  /** Under the name, in its panel. */
  description: string
  steps: readonly SetupStep[]
}

export const CAPTURE_GUIDES: readonly SetupGuide[] = [
  {
    key: 'apple_pay',
    icon: 'pay',
    tone: 'chart1',
    title: 'Apple Pay',
    subtitle: '4 étapes, une fois',
    description: 'Dans l’app Raccourcis, une fois.',
    steps: [
      {
        icon: 'zap',
        tone: 'chart1',
        say: 'Nouvelle automatisation',
        does: [{ verb: 'Touchez', tap: '+' }],
      },
      {
        icon: 'card',
        tone: 'chart2',
        say: 'Quand je paie',
        does: [
          { verb: 'Choisissez', tap: 'Transaction' },
          { verb: 'Cochez', tap: 'Vos cartes' },
          { verb: 'Sans rien demander :', tap: 'Exécuter immédiatement' },
        ],
      },
      {
        icon: 'text',
        tone: 'chart3',
        say: 'Le paiement en texte',
        does: [{ verb: 'Ajoutez l’action', tap: 'Texte' }],
        lines: ['Montant', 'Marchand', 'Carte ou pass'],
      },
      {
        icon: 'play',
        tone: 'chart4',
        say: 'L’envoyer à Capi',
        does: [
          { verb: 'Ajoutez l’action', tap: 'Exécuter le raccourci' },
          { verb: 'Choisissez', tap: 'Capi' },
        ],
      },
    ],
  },
  {
    key: 'siri',
    icon: 'mic',
    tone: 'chart4',
    title: 'Siri et bouton Action',
    subtitle: '«\u00a08 € café\u00a0»',
    description: 'Dire ou taper un paiement.',
    steps: [
      {
        icon: 'mic',
        tone: 'chart1',
        say: 'Siri',
        does: [
          { verb: 'Dites', tap: '«\u00a0Dis Siri, Capi\u00a0»' },
          { verb: 'Puis', tap: '8 € café' },
        ],
      },
      {
        icon: 'phone',
        tone: 'chart4',
        say: 'Bouton Action',
        does: [
          { verb: 'Dans Réglages :', tap: 'Raccourci' },
          { verb: 'Choisissez', tap: 'Capi' },
        ],
      },
    ],
  },
  {
    key: 'image',
    icon: 'image',
    tone: 'chart2',
    title: 'Capture d’écran ou ticket',
    subtitle: 'Partager l’image à Capi',
    description: 'L’image reste sur l’iPhone, seul son texte part.',
    steps: [
      {
        icon: 'key',
        tone: 'primary',
        say: 'Installer',
        does: [{ verb: 'Avec la clé, installez', tap: 'Capi · capture' }],
      },
      {
        icon: 'image',
        tone: 'chart2',
        say: 'Une image',
        does: [
          { verb: 'L’app de la banque :', tap: 'Capture d’écran' },
          { verb: 'Ou le ticket :', tap: 'Photo' },
        ],
      },
      {
        icon: 'share',
        tone: 'chart3',
        say: 'La partager',
        does: [
          { verb: 'Touchez', tap: 'Partager' },
          { verb: 'Choisissez', tap: 'Capi · capture' },
        ],
      },
      {
        icon: 'inbox',
        tone: 'chart4',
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
  keyActive: 'Clé active',
  noKey: 'Pas encore de clé',
  install: 'Installer',
  shortcut: 'Raccourci «\u00a0Capi\u00a0»',
  cards: 'Cartes',
  reach: 'Le téléphone doit joindre Capi (Tailscale).',
  openShortcuts: 'Ouvrir Raccourcis',
  cardAccount: 'Le compte de cette carte',
  forget: 'Oublier la carte',
  moved: 'Carte déplacée',
  forgotten: 'Carte oubliée',
} as const

/** Under « Raccourci « Capi » »: a second key replaces nothing, it adds one. */
export const shortcutSubtitle = (hasKey: boolean) =>
  hasKey ? 'Nouvelle clé et adresse' : 'Clé et adresse'

/** Whether one of the keys is the shortcut's. */
export const hasCaptureKey = (keys: readonly { scope: string }[]) =>
  keys.some((key) => key.scope === 'capture')

/** The app that holds the shortcuts and the automations, on an iPhone. */
export const SHORTCUTS_APP = 'shortcuts://'

/** The signed shortcuts the web app serves (#1018, #1020). */
export const SHORTCUT_FILES = {
  capi: '/shortcuts/Capi.shortcut',
  image: '/shortcuts/Capi-capture.shortcut',
} as const
