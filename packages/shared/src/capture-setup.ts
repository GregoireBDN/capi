/*
 * Réglages › Saisie automatique (#1018, #1020, redone in #1781 and #1821):
 * the words of the page, of what the owner does on his iPhone to set a way
 * up, and of a card's panel, the same in the web app and in the phone app
 * (#1503). Each app draws the icons and gives the colours their values. No
 * « clé » nor « adresse » on screen: the owner's everyday words only.
 */

/** A way's icon, by what it shows. */
export type SetupIcon = 'pay' | 'mic' | 'camera' | 'share'

/** A colour of the design system, by its name in both apps. */
export type SetupTone = 'primary' | 'chart1' | 'chart2' | 'chart3' | 'chart4'

/** A gesture: a verb, then the word to tap in Raccourcis. */
export interface SetupGesture {
  verb: string
  tap: string
}

/** A shortcut Capi shares by its iCloud link. */
export type ShortcutFile = 'capi' | 'image'

/** What is left once the shortcut is linked: how to use it, few words. */
export interface SetupReady {
  icon: SetupIcon
  say: string
  does: readonly SetupGesture[]
  /**
   * The shortcut waits to be switched on: iOS turns off the automation of a
   * shared shortcut, and no app may turn it on.
   */
  switchOn?: true
}

export type SetupGuideKey = 'apple_pay' | 'siri' | 'image'

/** One way to note a payment without typing. */
export interface SetupGuide {
  key: SetupGuideKey
  icon: SetupIcon
  tone: SetupTone
  /** Its card's name, and its panel's title. */
  title: string
  /** What the phone sends by this way (`PhoneCaptureSource`). */
  sources: readonly string[]
  /** The shortcut it needs, installed then linked. */
  shortcut: ShortcutFile
  ready: SetupReady
}

export const CAPTURE_GUIDES: readonly SetupGuide[] = [
  {
    key: 'apple_pay',
    icon: 'pay',
    tone: 'primary',
    title: 'Quand je paie',
    sources: ['apple_pay'],
    shortcut: 'capi',
    // Since iOS 27 the automation lives in the shortcut and comes with its
    // link: nothing to build, only its switch (the owner, 2026-12-31).
    ready: {
      icon: 'pay',
      say: 'Allume-le pour tes paiements',
      does: [
        { verb: 'Touche', tap: 'Modifier' },
        { verb: 'Sur la carte du paiement, touche', tap: 'la flèche' },
        { verb: 'Allume', tap: 'Automatisation' },
      ],
      switchOn: true,
    },
  },
  {
    key: 'siri',
    icon: 'mic',
    tone: 'chart4',
    title: 'En le disant',
    sources: ['dictation'],
    shortcut: 'capi',
    ready: {
      icon: 'mic',
      say: 'C’est prêt',
      does: [
        { verb: 'D’abord', tap: '«\u00a0Dis Siri, Capi\u00a0»' },
        { verb: 'Puis', tap: '8 € café' },
        { verb: 'Ou le bouton Action\u00a0:', tap: 'Raccourci Capi' },
      ],
    },
  },
  {
    key: 'image',
    icon: 'camera',
    tone: 'chart2',
    title: 'Avec une photo',
    sources: ['screenshot', 'photo'],
    shortcut: 'image',
    ready: {
      icon: 'share',
      say: 'C’est prêt',
      does: [
        { verb: 'Sur une image, touche', tap: 'Partager' },
        { verb: 'Choisis', tap: 'Capi-capture' },
      ],
    },
  },
]

export const captureGuide = (key: string | undefined) =>
  CAPTURE_GUIDES.find((guide) => guide.key === key)

/** The page's other words. */
export const CAPTURE_WORDS = {
  title: 'Saisie automatique',
  cards: 'Mes cartes',
  install: 'Installer',
  link: 'Relier',
  /** To pass a tap done before: never « Suivant » (the owner, 2026-12-31). */
  installed: 'Déjà installé',
  linked: 'Déjà relié',
  back: 'Retour',
  openShortcut: 'Ouvrir le raccourci',
  done: 'Terminé',
  works: 'Activé',
  toDo: 'À faire',
  cardAccount: 'Le compte de cette carte',
  forget: 'Oublier la carte',
  moved: 'Carte déplacée',
  forgotten: 'Carte oubliée',
} as const

/**
 * Where one is in setting a way up (#1821): the shortcut to install, to
 * link, its code made at that tap, then ready. Who is asking only when the
 * sign-in is old. Nothing else is asked and no step is numbered (the owner,
 * 2026-12-31): the code has no end, it only adds payments and is revoked in
 * Assistants.
 */
export type InstallPhase = 'install' | 'link' | 'identity' | 'ready'

export const INSTALL_TITLES: Record<Exclude<InstallPhase, 'ready'>, string> = {
  install: 'Installe le raccourci',
  link: 'Relie-le à Capi',
  identity: 'C’est bien toi\u00a0?',
}

/** « Retour ». */
export const installBack = (phase: InstallPhase): InstallPhase =>
  phase === 'link' ? 'install' : 'link'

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

/** What a screen reader hears once ready: its words, in order. */
export const readyHeard = ({ say, does }: SetupReady) =>
  [say, ...does.map(({ verb, tap }) => `${verb} ${tap}`)].join(', ')

/** What a computer says above the steps: all of it happens on the iPhone. */
export const ON_IPHONE = 'À faire sur ton iPhone'

/** The app that holds the shortcuts and the automations, on an iPhone. */
const SHORTCUTS_APP = 'shortcuts://'

/**
 * Where each shortcut is installed from (#1018, #1020). An iCloud link opens
 * Raccourcis on « Ajouter le raccourci » at once, where a file goes through
 * the browser's downloads (the owner, 2026-12-31). The owner shares it from
 * his iPhone (iOS 27, or the trigger is lost), again after each change of the
 * shortcut; it holds no code.
 */
export const SHORTCUT_LINKS = {
  capi: 'https://www.icloud.com/shortcuts/3a4b7058738d4d14a37ed1cd718f3c9b',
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

/** Opens the installed shortcut itself, where its automation is. */
export const openShortcut = (file: ShortcutFile) =>
  `${SHORTCUTS_APP}open-shortcut?name=${SHORTCUT_NAMES[file]}`
