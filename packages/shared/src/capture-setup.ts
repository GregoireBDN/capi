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

/** Where a step happens on the iPhone: the app whose screen is drawn. */
export type ScreenApp = 'shortcuts' | 'settings' | 'share'

/** The apps' names, as the iPhone writes them. */
export const SCREEN_APPS: Record<ScreenApp, string> = {
  shortcuts: 'Raccourcis',
  settings: 'Réglages',
  share: 'Partager',
}

export interface ScreenRow {
  text: string
  /** Drawn with its tick, as once chosen. */
  ticked?: boolean
  /** To tap: ringed and numbered. */
  hit?: boolean
  /**
   * Written in a field, on as many lines as it takes, ringed, the step's
   * « Copier » at its corner (the owner's « La phrase dans l'écran »,
   * 2026-12-30).
   */
  typed?: boolean
}

export interface ScreenGroup {
  label?: string
  rows: readonly ScreenRow[]
}

/**
 * The iPhone's screen at a step (#1806, the owner's « Écran et pastilles »,
 * 2026-12-30): a drawing in few lines, never a copy of iOS, with what to tap
 * ringed. Words only: no card name, no amount, none of his shortcuts.
 */
export interface SetupScreen {
  app: ScreenApp
  title: string
  /** The round key at the top right, and whether it is to tap. */
  action?: string
  actionHit?: boolean
  groups: readonly ScreenGroup[]
  /**
   * The round key at the bottom, in the middle: always to tap. The drawing
   * is then the telephone's lower half, with this key alone.
   */
  foot?: string
}

export interface SetupStep {
  icon: SetupIcon
  say: string
  does: readonly SetupGesture[]
  /** The step installs this shortcut: its key makes the code it asks. */
  installs?: ShortcutFile
  /**
   * The sentence to paste in « Décrire un raccourci » (#1806): since
   * iOS 26 Raccourcis builds the actions from a few words, which the owner
   * prefers to looking for them one by one (2026-12-30).
   */
  describe?: string
  /** The iPhone's screen at this step, when it has one to draw. */
  screen?: SetupScreen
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

/**
 * What « Quand je paie » asks Raccourcis to build: the payment as three
 * lines, handed to the Capi shortcut. Not yet proven on an automation.
 */
const PAY_SENTENCE =
  'Exécute le raccourci Capi avec un texte de trois lignes\u00a0: le montant, le marchand, puis la carte ou le pass de la transaction.'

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
        // Only the « + »: the way there through « Bibliothèque » was wrong
        // for the owner (2026-12-30).
        say: 'Dans Automatisation, touche\u00a0+',
        does: [],
        screen: {
          app: 'shortcuts',
          title: 'Automatisation',
          groups: [],
          foot: '+',
        },
      },
      {
        icon: 'card',
        say: 'À chaque paiement',
        does: [
          { verb: 'Choisissez', tap: 'Transaction' },
          { verb: 'Cochez', tap: 'Vos cartes' },
          { verb: 'Puis', tap: 'Exécuter immédiatement' },
        ],
        screen: {
          app: 'shortcuts',
          title: 'Transaction',
          action: 'Suivant',
          groups: [
            {
              label: 'Lorsque je touche',
              rows: [{ text: 'Vos cartes', ticked: true, hit: true }],
            },
            {
              rows: [
                { text: 'Exécuter après confirmation' },
                { text: 'Exécuter immédiatement', ticked: true, hit: true },
              ],
            },
          ],
        },
      },
      {
        icon: 'text',
        say: 'Décris-le',
        // The drawn screen says it all: the sentence in its field, « Copier »
        // on it. Raccourcis then asks which shortcut « Capi » to run (seen
        // on the owner's iPhone, 2026-12-30).
        does: [],
        describe: PAY_SENTENCE,
        screen: {
          app: 'shortcuts',
          title: 'Nouv. raccourci',
          action: 'Modifier',
          groups: [
            {
              label: 'Que voulez-vous que votre raccourci fasse\u00a0?',
              rows: [{ text: PAY_SENTENCE, typed: true }],
            },
          ],
        },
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
        screen: {
          app: 'settings',
          title: 'Bouton Action',
          groups: [
            { rows: [{ text: 'Raccourci', hit: true }] },
            {
              label: 'Raccourci',
              rows: [{ text: 'Capi', ticked: true, hit: true }],
            },
          ],
        },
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
        screen: {
          app: 'share',
          title: 'Partager',
          groups: [
            {
              rows: [
                { text: 'Copier' },
                { text: 'Capi\u00a0·\u00a0capture', hit: true },
              ],
            },
          ],
        },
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
  start: 'Commencer',
  install: 'Installer',
  link: 'Relier',
  /** Instead of « Suivant » before the install: only one key says what to do. */
  installed: 'Déjà installé',
  copy: 'Copier',
  copied: 'Copié',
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
 * Where the first step of a way is (#1821, the owner's remarks of
 * 2026-12-31): the shortcut's name, how long its code lasts, who is asking
 * when the sign-in is old, the shortcut to install, then the key that opens
 * it with its code. All in the steps' own panel, « Retour » going one back.
 */
export type InstallPhase = 'start' | 'duration' | 'identity' | 'ready' | 'link'

export const INSTALL_TITLES: Record<Exclude<InstallPhase, 'start'>, string> = {
  duration: 'Pour combien de temps\u00a0?',
  identity: 'C’est bien toi\u00a0?',
  ready: 'Installe le raccourci',
  link: 'Relie-le à Capi',
}

/** « Retour » in the first step. The code made is kept, not made again. */
export const installBack = (phase: InstallPhase): InstallPhase => {
  if (phase === 'link') return 'ready'
  return phase === 'identity' ? 'duration' : 'start'
}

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
    ...(step.describe ? [step.describe] : []),
  ].join(', ')

/**
 * A screen's rows with the number of each thing to tap, in the order the
 * eye meets them: the groups from the top, then the key at the top right,
 * since the lists it sits above are read first, then the one at the bottom.
 */
export function numberedScreen(screen: SetupScreen) {
  let count = 0
  const groups = screen.groups.map((group) => ({
    label: group.label,
    rows: group.rows.map((row) => ({
      text: row.text,
      ticked: row.ticked === true,
      typed: row.typed === true,
      hit: row.hit ? ++count : 0,
    })),
  }))
  const actionHit = screen.actionHit ? ++count : 0
  return { groups, actionHit, footHit: screen.foot ? ++count : 0 }
}

/** What a computer says above the steps: all of it happens on the iPhone. */
export const ON_IPHONE = 'À faire sur ton iPhone'

/** The app that holds the shortcuts and the automations, on an iPhone. */
export const SHORTCUTS_APP = 'shortcuts://'

/**
 * Where each shortcut is installed from (#1018, #1020). An iCloud link opens
 * Raccourcis on « Ajouter le raccourci » at once, where a file goes through
 * the browser's downloads (the owner, 2026-12-31). The owner shares it from
 * his Raccourcis, again after each change of the shortcut; it holds no code.
 */
export const SHORTCUT_LINKS = {
  capi: 'https://www.icloud.com/shortcuts/d18df2b414ea4947832778c3dfee6b80',
  image: 'https://www.icloud.com/shortcuts/aff62b98cd9a4aa39bba21dcf4a58ff2',
} as const

/** The name iOS gives an installed shortcut: the shared one's. */
const SHORTCUT_NAMES = { capi: 'Capi', image: 'Capi-capture' } as const

/**
 * Opens the installed shortcut with its code (#1821), which it keeps: no
 * question at its import, which leaves iOS 27's « Ajouter le raccourci »
 * doing nothing, and nothing to copy.
 */
export const linkShortcut = (file: ShortcutFile, code: string) =>
  `${SHORTCUTS_APP}run-shortcut?name=${SHORTCUT_NAMES[file]}&input=text&text=${encodeURIComponent(code)}`
