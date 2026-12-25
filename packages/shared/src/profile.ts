import { BACKUP_RETENTION_MONTHS } from './privacy'

/** The longest name an account takes. */
export const MAX_NAME_LENGTH = 255

const MEMBER_SINCE = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Europe/Paris',
})

/** « 3 décembre 2026 », the day the account was made, in Paris. */
export const memberSince = (createdAt: string): string =>
  MEMBER_SINCE.format(new Date(createdAt))

/** The word typed at the last step of deleting the account. */
export const DELETE_WORD = 'SUPPRIMER'

/** Whatever the case and the spaces around it. */
export const isDeleteWord = (typed: string): boolean =>
  typed.trim().toUpperCase() === DELETE_WORD

/**
 * When the data goes (#547): every row the user owns at once, the backups'
 * copy once they expire.
 */
export const DELETED_WHEN = [
  { figure: 'Aujourd’hui', caption: 'Dans Capi', now: true },
  {
    figure: `${BACKUP_RETENTION_MONTHS} mois`,
    caption: 'Sauvegardes',
    now: false,
  },
] as const

/** 409: the last admin stays while other users have an account. */
export const LAST_ADMIN = 'Administrateur : d’autres comptes existent encore'
