/**
 * How long the nightly backups keep a copy (ADR 0001 § 7: 7 daily, 4
 * weekly, 12 monthly). #551 may shorten it: change it here only.
 */
export const BACKUP_RETENTION_MONTHS = 12

export interface PrivacyWords {
  key: 'what' | 'where' | 'who' | 'tracking' | 'claude' | 'how-long'
  /** Two or three words. */
  title: string
  /** A few words under it. */
  brief: string
}

/**
 * The six facts in a few words (#552): in the sheet before a first import
 * (#670) and on top of `/confidentialite`. Each one must stay true (the
 * infra repo holds the server and the backups).
 */
export const PRIVACY_WORDS: readonly PrivacyWords[] = [
  {
    key: 'what',
    title: 'Vos relevés',
    brief: 'Opérations, soldes, budgets, placements.',
  },
  {
    key: 'where',
    title: 'En Europe',
    brief: 'Serveur et copies chiffrées dans l’UE.',
  },
  {
    key: 'who',
    title: 'Personne d’autre',
    brief: 'Ni l’admin ni les autres ne les consultent.',
  },
  {
    key: 'tracking',
    title: 'Aucun traceur',
    brief: 'Ni publicité, ni outil extérieur.',
  },
  {
    key: 'claude',
    title: 'Claude, au choix',
    brief: 'Seulement si vous le branchez.',
  },
  {
    key: 'how-long',
    title: `${BACKUP_RETENTION_MONTHS} mois de copies`,
    brief: `Gardées ${BACKUP_RETENTION_MONTHS} mois après suppression du compte.`,
  },
]

export type PrivacyCardId =
  | 'you'
  | 'friends'
  | 'capi'
  | 'assistants'
  | 'europe'
  | 'leaving'

export interface PrivacyCard {
  id: PrivacyCardId
  /** Big, on the card, cut where its lines end. */
  title: string
  /** Under it, one breath. */
  line: string
}

/**
 * Réglages › Confidentialité (#1855, the owner's « Grandes cartes à faire
 * défiler »): one idea a card, its drawing in `privacy-art.ts`. « Je » is
 * the person who runs Capi, who can open the database like any host: said
 * here, never hidden. Every line must stay true and agree with
 * `/confidentialite` and `docs/gdpr/`.
 */
export const PRIVACY_CARDS: readonly PrivacyCard[] = [
  {
    id: 'you',
    title: 'Ton argent\nne regarde\nque toi',
    line: 'Ni pub, ni curieux.',
  },
  {
    id: 'friends',
    title: 'Tes amis\nvoient ce que\ntu partages',
    line: 'Le reste, jamais.',
  },
  {
    id: 'capi',
    title: 'Capi ferme\nles yeux',
    line: 'Je peux regarder, mais seulement si tu demandes de l’aide. Chaque fois est notée.',
  },
  {
    id: 'assistants',
    title: 'L’IA\u00a0? Si tu\nla branches',
    line: 'Claude, ChatGPT, Gemini\u00a0: jamais sans ton accord.',
  },
  {
    id: 'europe',
    title: 'Gardé en\nEurope',
    line: 'Seuls les e-mails passent par les États-Unis, sans ton solde.',
  },
  {
    id: 'leaving',
    title: 'Tu pars\u00a0?\nTout s’efface',
    line: `Les copies aussi, en ${BACKUP_RETENTION_MONTHS}\u00a0mois au plus.`,
  },
]

/** No card for the assistants while « Assistant IA » is off (#1053). */
export const privacyCards = (assistant: boolean): PrivacyCard[] =>
  PRIVACY_CARDS.filter(({ id }) => assistant || id !== 'assistants')

/** The policy, whole. */
export const PRIVACY_DETAIL = 'Tout le détail'

/**
 * The testers' counters (#1523): the switch that says no, for testers only.
 * What is counted was told at sign-up (`TESTER_SIGN_UP`) and is in the policy.
 */
export const TESTER_NOTICE = {
  switch: 'Aider à améliorer Capi',
  detail: 'Jamais tes montants. Un refus efface tout.',
} as const

/**
 * The same, before the account exists: four screens of their own between
 * the invitation and the account, on the web and in the app (the owner,
 * 2026-12-29: one idea a screen, « Suivant », and everything that is
 * counted, not only a part of it), the last one saying how to send a word (his
 * ask, 2026-12-31, #1845). « Je » is the person who invites. What
 * Capi's dot plays above them is `tester-dot.ts`.
 */
export const TESTER_SIGN_UP = {
  steps: [
    {
      title: ['Merci de tester Capi'],
      text: ['Je la construis seul.', 'Ton aide va vraiment la changer.'],
      go: 'Suivant',
    },
    {
      // Counted with their first name (`usage_days`, `usage_blocks`), then
      // without it: the pages and the gestures (`usage_counts`).
      title: ['Tu coinces ?', 'Je le vois, je répare'],
      text: [
        'Ton prénom, ton étape, ton temps.',
        'Ce que tu utilises, sans ton nom.',
      ],
      go: 'Suivant',
    },
    {
      // Never counted, never shown to them.
      title: ['Ton argent,', 'je ne le vois pas'],
      text: ['Tes comptes et tes montants', 'restent à toi.'],
      note: 'Tu peux changer d’avis dans les réglages.',
      go: 'D’accord',
    },
    {
      // The testers' tab (#1845, `feedback-tab.ts`).
      title: ['Un souci, une idée ?', 'Dis-le avec la goutte'],
      text: ['Elle est au bord de chaque page.', 'Tes montants sont cachés.'],
      go: 'C’est compris',
    },
  ],
} as const

/**
 * « Accès de Capi » (#743): each time the person who runs the server opened
 * the database outside the app, over the last 12 months.
 */
export const DATABASE_ACCESS = {
  title: 'Accès de Capi',
  none: 'Aucun accès en un an',
} as const

/** On the row's right: « 2 en un an ». */
export const accessCount = (count: number): string =>
  count === 0 ? 'Aucun' : `${count} en un an`

/** How the person who runs the server opened the database (#743). */
export const DATABASE_ACCESS_LABELS = {
  direct: 'Accès direct',
  dump: 'Copie de la base',
} as const

const ACCESS_TIME = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
})

/** « 3 déc. 2026, 14:05 », in Paris. */
export const accessTime = (at: string): string =>
  ACCESS_TIME.format(new Date(at))
