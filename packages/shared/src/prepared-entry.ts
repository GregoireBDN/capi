/**
 * What the assistant prepared (#1675, #1929), said in the card of its bubble on the
 * web and in the phone app, and saved through the routes of the pages: the
 * same words and the same bodies on both.
 */

import {
  currentDay,
  formatMonth,
  monthCells,
  monthOf,
  monthWord,
} from './calendar'
import { linkToPage } from './conversation'
import {
  formatBudgetAmount,
  formatCalendarDate,
  formatWholeEuros,
} from './money'

/** Someone's part of an expense; without an id, someone new. */
interface PreparedShare {
  readonly personId: string | null
  readonly name: string
  readonly amountCents: number
}

/** What these rules read of `AssistantPreparedDto`. */
export interface PreparedEntry {
  readonly kind:
    | 'budget'
    | 'envelope'
    | 'top_up'
    | 'operation'
    | 'share'
    | 'repayment'
  readonly accountName: string | null
  readonly amountCents: number | null
  readonly monthlyCents: number | null
  readonly beforeCents: number | null
  readonly dueDate: string | null
  readonly from: string | null
  /** The day of an operation, or the one money was paid back. */
  readonly date: string | null
  readonly isMoneyIn: boolean
  readonly shares: readonly PreparedShare[]
  /** The expense shared, or the transfer that pays back. */
  readonly transactionId: string | null
}

export interface EntryWords {
  /** Under its name: what it is. */
  readonly kind: string
  /** Null for an envelope without a target. */
  readonly figure: string | null
  readonly under: string | null
  readonly key: string
  /** In the key's place once it is saved. */
  readonly done: string
}

type KindWords = Pick<EntryWords, 'kind' | 'key' | 'done'>

const KINDS = {
  budget: { kind: 'Budget', key: 'Enregistrer', done: 'Enregistré' },
  envelope: {
    kind: 'Nouvelle enveloppe',
    key: 'Créer l’enveloppe',
    done: 'Créée',
  },
  top_up: { kind: 'Enveloppe', key: 'Mettre de côté', done: 'Mis de côté' },
  share: { kind: 'Dépense partagée', key: 'Partager', done: 'Partagée' },
} as const

function kindWords({ kind, isMoneyIn }: PreparedEntry): KindWords {
  if (kind === 'operation')
    return isMoneyIn
      ? { kind: 'Revenu', key: 'Ajouter', done: 'Ajouté' }
      : { kind: 'Dépense', key: 'Ajouter', done: 'Ajoutée' }
  if (kind === 'repayment')
    return {
      kind: isMoneyIn ? 'Vous a remboursé' : 'Vous remboursez',
      key: 'Noter',
      done: 'Noté',
    }
  return KINDS[kind]
}

const joined = (words: readonly (string | false | null)[]) =>
  words.filter(Boolean).join(', ') || null

/** « pour août 2027 »; a day inside the month is said whole. */
function dueWords(dueDate: string): string {
  const month = monthOf(dueDate)
  const isMonthEnd = monthCells(month).filter(Boolean).at(-1) === dueDate
  return isMonthEnd
    ? `pour ${formatMonth(month).toLowerCase()}`
    : `pour le ${formatCalendarDate(dueDate)}`
}

/** « hier », « le 5 novembre », « le 1er mars 2025 ». */
function dayWords(date: string, today: string): string {
  if (date === today) return 'aujourd’hui'
  const ago = (Date.parse(today) - Date.parse(date)) / DAY_MS
  if (ago === 1) return 'hier'
  const day = Number(date.slice(8))
  return [
    'le',
    day === 1 ? '1er' : day,
    monthWord(monthOf(date)),
    // In January, « le 28 décembre » is the last one.
    ...(ago < ONE_OF_ITS_NAME ? [] : [date.slice(0, 4)]),
  ].join(' ')
}
const DAY_MS = 86_400_000
/** Days: no other « 28 décembre » is as near. */
const ONE_OF_ITS_NAME = 300

function budgetWords(entry: PreparedEntry, today: string): string | null {
  const { beforeCents, amountCents, from } = entry
  return joined([
    'par mois',
    from !== null &&
      from > monthOf(today) &&
      `dès ${formatMonth(from).toLowerCase()}`,
    beforeCents !== null &&
      beforeCents !== amountCents &&
      `au lieu de ${formatBudgetAmount(beforeCents)}`,
  ])
}

const envelopeWords = ({ dueDate, monthlyCents }: PreparedEntry) =>
  joined([
    dueDate !== null && dueWords(dueDate),
    monthlyCents !== null && `${formatWholeEuros(monthlyCents)} par mois`,
  ])

const operationWords = (
  { date, accountName, shares }: PreparedEntry,
  today: string,
) =>
  joined([
    date && dayWords(date, today),
    accountName && `sur ${accountName}`,
    ...shares.map(
      ({ name, amountCents }) =>
        `dont ${formatBudgetAmount(amountCents)} pour ${name}`,
    ),
  ])

/** Under their part: of what, and for whom. */
const shareWords = (
  { date, amountCents, shares }: PreparedEntry,
  today: string,
) =>
  joined([
    ...shares.map(({ personId, name }) =>
      personId ? `pour ${name}` : `pour ${name}, nouveau contact`,
    ),
    amountCents !== null &&
      [`sur ${formatBudgetAmount(amountCents)}`, date && dayWords(date, today)]
        .filter(Boolean)
        .join(' '),
  ])

function repaymentWords(
  { date, transactionId }: PreparedEntry,
  today: string,
): string | null {
  if (!date) return null
  const day = dayWords(date, today)
  if (!transactionId) return `${day}, sans virement`
  return day.startsWith('le ')
    ? `par le virement du ${day.slice(3)}`
    : `par le virement d’${day}`
}

const UNDER: Record<
  PreparedEntry['kind'],
  (entry: PreparedEntry, today: string) => string | null
> = {
  budget: budgetWords,
  envelope: envelopeWords,
  top_up: ({ accountName }) => accountName && `depuis ${accountName}`,
  operation: operationWords,
  share: shareWords,
  repayment: repaymentWords,
}

/** What the card writes big: of a shared expense, the part of the others. */
const figureOf = ({ kind, amountCents, shares }: PreparedEntry) =>
  kind === 'share'
    ? shares.reduce((sum, share) => sum + share.amountCents, 0)
    : amountCents

export function entryWords(
  entry: PreparedEntry,
  today: string = currentDay(),
): EntryWords {
  const cents = figureOf(entry)
  return {
    ...kindWords(entry),
    figure: cents === null ? null : formatBudgetAmount(cents),
    under: UNDER[entry.kind](entry, today),
  }
}

/** What the key to that page is called aloud; it reads « Ouvrir ». */
export function openWords(page: string): string {
  if (page === '/budget') return 'Ouvrir Budget'
  if (page === OPERATIONS) return 'Ouvrir Opérations'
  return page.startsWith(OWED) ? 'Ouvrir Remboursements' : 'Ouvrir l’enveloppe'
}
export const OPERATIONS = '/transactions'
export const OWED = '/owed'

/** Where « Ouvrir » leads: for an operation, its month and its name. */
export function savedLink(
  page: string,
  { kind, name, date }: Pick<PreparedEntry, 'kind' | 'date'> & { name: string },
) {
  const link = linkToPage(page)
  if (kind !== 'operation' || !date) return link
  return {
    ...link,
    operations: {
      month: monthOf(date),
      categoryId: null,
      accountId: null,
      q: name,
      refund: false,
    },
  }
}
