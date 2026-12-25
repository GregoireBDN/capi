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
      'Sur un serveur loué dans l’Union européenne. Chaque nuit, une copie chiffrée part chez un second hébergeur, lui aussi dans l’Union européenne. Seuls les e-mails de Capi passent par un prestataire américain, sans montant ni libellé.',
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
    brief: 'Ni statistiques, ni publicité.',
    detail:
      'Aucune statistique d’usage, aucune publicité. Les cours des cryptos sont demandés sans vos quantités ni vos montants.',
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
