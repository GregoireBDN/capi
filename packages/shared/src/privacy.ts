/**
 * How long the nightly backups keep a copy (ADR 0001 § 7: 7 daily, 4
 * weekly, 12 monthly). #551 may shorten it: change it here only.
 */
export const BACKUP_RETENTION_MONTHS = 12

export interface PrivacyWords {
  key: 'what' | 'where' | 'who' | 'tracking' | 'claude' | 'how-long'
  /** Two or three words. */
  title: string
  /** The whole answer, a sentence or two. */
  detail: string
  /** A few words, for the sheet before a first import (#670). */
  brief: string
}

/**
 * The testers' notice (#552): what is stored, where, who can read it, how
 * long, and what leaves the server. Plain facts, no legal wording; each one
 * must stay true (the infra repo holds the server and the backups). Each
 * app draws them with its own icons.
 */
export const PRIVACY_WORDS: readonly PrivacyWords[] = [
  {
    key: 'what',
    title: 'Vos relevés',
    brief: 'Opérations, soldes, budgets, placements.',
    detail:
      'Les relevés que vous importez, vos opérations, soldes, budgets, enveloppes, placements et contacts, et la clé publique de vos portefeuilles crypto.',
  },
  {
    key: 'where',
    title: 'En Europe',
    brief: 'Serveur et copies chiffrées dans l’UE.',
    detail:
      'Sur un serveur loué dans l’Union européenne. Chaque nuit, une copie chiffrée part chez un second hébergeur, lui aussi dans l’Union européenne. Seuls les e-mails de Capi passent par un prestataire américain, sans solde ni libellé bancaire ; un montant n’y figure que pour une dépense partagée entre amis.',
  },
  {
    key: 'who',
    title: 'Personne d’autre',
    brief: 'Ni l’admin ni les autres ne les consultent.',
    detail:
      'La personne qui gère le serveur ne consulte pas vos données, sauf si vous lui demandez de l’aide. Comme tout hébergeur, elle en a techniquement les moyens : chaque fois qu’elle ouvre la base hors de l’app, c’est noté et affiché ici, dans Transparence. Les autres utilisateurs ne voient jamais vos données, seulement ce que vous partagez avec eux.',
  },
  {
    key: 'tracking',
    title: 'Aucun traceur',
    brief: 'Ni publicité, ni outil extérieur.',
    detail:
      'Aucune publicité, aucun outil de mesure extérieur. Si vous testez Capi, il compte votre temps et ce qui vous bloque, jamais vos montants. Les cours des cryptos sont demandés sans vos quantités.',
  },
  {
    key: 'claude',
    title: 'Claude, au choix',
    brief: 'Seulement si vous le branchez.',
    detail:
      'Si vous branchez Claude (Menu › Assistants), ce qu’il lit de vos comptes passe par Anthropic. Sans ce branchement, rien ne sort du serveur.',
  },
  {
    key: 'how-long',
    title: `${BACKUP_RETENTION_MONTHS} mois de copies`,
    brief: `Gardées ${BACKUP_RETENTION_MONTHS} mois après suppression du compte.`,
    detail: `Vos données restent tant que votre compte existe. Une fois le compte supprimé, les copies de sauvegarde en gardent une trace jusqu’à ${BACKUP_RETENTION_MONTHS} mois.`,
  },
]

/**
 * What a tester is told of the counters (#1523) in
 * Réglages › Confidentialité with the switch that says no.
 */
export const TESTER_NOTICE = {
  title: 'Vous testez Capi',
  switch: 'Aider à améliorer Capi',
  detail:
    'La personne qui vous a invité voit votre prénom, où vous en êtes, le temps passé et ce qui vous bloque. Jamais vos comptes ni vos montants. Si vous dites non, tout est effacé.',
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
