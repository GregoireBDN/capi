import type { NotificationSubject } from '#/email'
import {
  NOTIFICATION_KINDS,
  type NotificationFamily,
  type NotificationMessage,
} from './notification-kinds'

/** What a notification's email says: its blue word, its sentence, its lines. */
interface NoticeEmail {
  about: NotificationSubject
  sentence: string
  lines: string[]
}

const OF_FAMILY: Record<NotificationFamily, NotificationSubject> = {
  reminders: 'reminder',
  budget: 'budget',
  subscriptions: 'subscription',
  friends: 'owed',
  investments: 'growth',
  security: 'security',
}

/** The friends' kinds that are not about a shared expense. */
const OF_KIND: Readonly<Record<string, NotificationSubject>> = {
  link_requested: 'friends',
  invitation_accepted: 'friends',
  shared_budget_changed: 'shared',
}

/**
 * Kinds whose second line on a phone already says it all (« Budget Courses
 * dépassé » under « Budget dépassé »): the email says that line alone.
 */
const SAID_BY_THE_BODY: ReadonlySet<string> = new Set([
  'note_my_day',
  'close_month',
  'prepare_budget',
  'to_review',
  'repayments_to_link',
  'budget_almost_reached',
  'budget_over',
  'ahead_of_month',
  'month_end_below_threshold',
  'envelope_filled',
  'envelope_due',
  'gift_card_expiring',
  'debit_tomorrow',
  'expected_not_arrived',
  'price_changed',
  'subscription_detected',
  'prepaid_renewal',
  'investment_values',
  'wallet_sync_failed',
])

/**
 * What the email of a notification says. A phone shows a short title and a
 * line; an email has the room for one whole sentence, so a friend's request
 * names the expense and its day.
 */
export function noticeEmail(
  kind: string,
  { title, body }: Pick<NotificationMessage, 'title' | 'body'>,
): NoticeEmail {
  const known = NOTIFICATION_KINDS[kind]
  const about = OF_KIND[kind] ?? (known ? OF_FAMILY[known.family] : 'digest')
  const lines = body ? body.split('\n') : []
  if (body && SAID_BY_THE_BODY.has(kind)) {
    return { about, sentence: body, lines: [] }
  }
  const claims = kind in SAY_CLAIMS ? readClaims(lines) : null
  return claims
    ? { about, ...SAY_CLAIMS[kind](title, claims) }
    : { about, sentence: title, lines }
}

interface ClaimRead {
  /** « le restaurant », « « Chez Léon » », or null when it is not known. */
  name: string | null
  /** « 19 novembre » */
  day: string
  line: string
}

interface ClaimsRead {
  claims: ClaimRead[]
  /** Beyond the three shown. */
  more: number
}

type Said = Pick<NoticeEmail, 'sentence' | 'lines'>

/** « … pour le restaurant du 19 novembre », « … pour 3 dépenses ». */
const forWhat = (title: string, read: ClaimsRead): Said => {
  const [only] = read.claims
  // « Alex t'a remboursé le restaurant », but « … une partie pour … ».
  const said = title.endsWith(' remboursé') ? title : `${title} pour`
  if (count(read) > 1) {
    return { sentence: `${said} ${count(read)} dépenses`, lines: list(read) }
  }
  const what = only.name
    ? named(only.name, only.day)
    : `une dépense du\u00a0${only.day}`
  return { sentence: `${said} ${what}`, lines: [] }
}

/** The titles that already count the expenses: « Alex a ajouté 2 dépenses ». */
const whichOne = (title: string, read: ClaimsRead): Said => {
  const [only] = read.claims
  if (count(read) > 1) return { sentence: title, lines: list(read) }
  return {
    sentence: only.name
      ? `${title}\u00a0: ${named(only.name, only.day)}`
      : `${title}, celle du\u00a0${only.day}`,
    lines: [],
  }
}

const SAY_CLAIMS: Readonly<
  Record<string, (title: string, read: ClaimsRead) => Said>
> = {
  repayment_requested: forWhat,
  friend_repaid: forWhat,
  shared_expense_added: whichOne,
}

const count = ({ claims, more }: ClaimsRead) => claims.length + more

const list = ({ claims, more }: ClaimsRead) => [
  ...claims.map(({ line }) => line),
  ...(more > 0 ? [more === 1 ? 'et 1 autre' : `et ${more} autres`] : []),
]

const named = (name: string, day: string) =>
  name.startsWith('«') ? `${name}, le\u00a0${day}` : `${name} du\u00a0${day}`

/** « 19 nov. » → « 19 novembre », for the twelve months. */
const LONG_MONTHS = new Map(
  Array.from({ length: 12 }, (_, month) => {
    const day = new Date(Date.UTC(2026, month, 1))
    const name = (style: 'short' | 'long') =>
      new Intl.DateTimeFormat('fr-FR', {
        month: style,
        timeZone: 'UTC',
      }).format(day)
    return [name('short'), name('long')] as const
  }),
)

const CLAIM_LINE = /^(?:(.+) · )?(\d{1,2}) (\S+)$/
const MORE_LINE = /^et (\d+) autres?$/

/** The lines of `claimLines` read back; null when one is not of its own. */
function readClaims(lines: readonly string[]): ClaimsRead | null {
  const claims: ClaimRead[] = []
  let more = 0
  for (const line of lines) {
    const rest = MORE_LINE.exec(line)
    const [, title, date, month] = CLAIM_LINE.exec(line) ?? []
    const long = LONG_MONTHS.get(month)
    if (rest) more = Number(rest[1])
    else if (long)
      claims.push(readClaim(title, `${date === '1' ? '1er' : date} ${long}`))
    else return null
  }
  return claims.length > 0 ? { claims, more } : null
}

function readClaim(title: string | undefined, day: string): ClaimRead {
  return title
    ? { name: withArticle(title), day, line: `${title}, ${day}` }
    : { name: null, day, line: `Dépense du ${day}` }
}

/** The everyday titles a sentence can name as one would say them. */
const ARTICLES: Readonly<Record<string, readonly string[]>> = {
  'le ': [
    'restaurant',
    'resto',
    'cinéma',
    'ciné',
    'taxi',
    'dîner',
    'déjeuner',
    'loyer',
    'train',
    'cadeau',
    'concert',
    'musée',
    'parking',
    'péage',
    'bar',
    'café',
  ],
  'la ': ['pharmacie', 'boulangerie', 'location', 'pizza'],
  'les ': ['courses', 'vacances', 'billets', 'cadeaux', 'péages'],
  'l’': ['essence', 'hôtel', 'électricité', 'eau', 'assurance', 'avion'],
}

/** « Restaurant » → « le restaurant »; any other title in quotes, as typed. */
function withArticle(title: string): string {
  const word = title.toLocaleLowerCase('fr-FR')
  const [article] =
    Object.entries(ARTICLES).find(([, words]) => words.includes(word)) ?? []
  return article ? `${article}${word}` : `«\u00a0${title}\u00a0»`
}
