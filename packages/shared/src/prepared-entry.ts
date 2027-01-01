/**
 * What the assistant prepared (#1675), said in the card of its bubble on the
 * web and in the phone app, and saved through the routes of the pages: the
 * same words and the same bodies on both.
 */

import { currentMonth, formatMonth, monthCells, monthOf } from './calendar'
import {
  formatBudgetAmount,
  formatCalendarDate,
  formatWholeEuros,
} from './money'

/** What these rules read of `AssistantPreparedDto`. */
export interface PreparedEntry {
  readonly kind: 'budget' | 'envelope' | 'top_up'
  readonly accountName: string | null
  readonly amountCents: number | null
  readonly monthlyCents: number | null
  readonly beforeCents: number | null
  readonly dueDate: string | null
  readonly from: string | null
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

const KINDS = {
  budget: { kind: 'Budget', key: 'Enregistrer', done: 'Enregistré' },
  envelope: {
    kind: 'Nouvelle enveloppe',
    key: 'Créer l’enveloppe',
    done: 'Créée',
  },
  top_up: { kind: 'Enveloppe', key: 'Mettre de côté', done: 'Mis de côté' },
} as const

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

function underWords(entry: PreparedEntry, thisMonth: string): string | null {
  const { kind, beforeCents, amountCents, dueDate, monthlyCents, from } = entry
  if (kind === 'top_up')
    return entry.accountName && `depuis ${entry.accountName}`
  if (kind === 'budget')
    return joined([
      'par mois',
      from !== null &&
        from > thisMonth &&
        `dès ${formatMonth(from).toLowerCase()}`,
      beforeCents !== null &&
        beforeCents !== amountCents &&
        `au lieu de ${formatBudgetAmount(beforeCents)}`,
    ])
  return joined([
    dueDate !== null && dueWords(dueDate),
    monthlyCents !== null && `${formatWholeEuros(monthlyCents)} par mois`,
  ])
}

export function entryWords(
  entry: PreparedEntry,
  thisMonth: string = currentMonth(),
): EntryWords {
  return {
    ...KINDS[entry.kind],
    figure:
      entry.amountCents === null ? null : formatBudgetAmount(entry.amountCents),
    under: underWords(entry, thisMonth),
  }
}

/** Once saved, the page that has it. */
export const entryPage = (envelopeId: string | null): string =>
  envelopeId === null ? '/budget' : `/envelopes/${envelopeId}`

/** What the key to that page is called aloud; it reads « Ouvrir ». */
export const openWords = (page: string): string =>
  page === '/budget' ? 'Ouvrir Budget' : 'Ouvrir l’enveloppe'

/** All it takes to save one. */
export interface SavedEntry<TIcon extends string> extends PreparedEntry {
  readonly name: string
  readonly icon: TIcon | null
  readonly color: string | null
  readonly categoryId: string | null
  readonly categoryIds: readonly string[]
  readonly envelopeId: string | null
  readonly accountId: string | null
}

/** The writes of each app's own client, which refresh its screens. */
export interface EntryWrites<TIcon extends string> {
  budget: (save: {
    categoryId: string
    month: string
    cents: number
  }) => Promise<unknown>
  /** Gives the envelope it creates. */
  envelope: (body: {
    name: string
    icon: TIcon | null
    color: string | null
    targetCents: number | null
    dueDate: string | null
    categoryIds: string[]
  }) => Promise<{ readonly id: string }>
  /** From what is « libre » on the account. */
  move: (body: {
    accountId: string
    fromEnvelopeId: null
    toEnvelopeId: string
    amountCents: number
  }) => Promise<unknown>
}

/** Saves it by its page's own route; gives the page that has it. */
export async function saveEntry<TIcon extends string>(
  entry: SavedEntry<TIcon>,
  writes: EntryWrites<TIcon>,
): Promise<string> {
  const { kind, categoryId, envelopeId, accountId, amountCents, from } = entry
  if (kind === 'envelope') {
    const { id } = await writes.envelope({
      name: entry.name,
      icon: entry.icon,
      color: entry.color,
      targetCents: amountCents,
      dueDate: entry.dueDate,
      categoryIds: [...entry.categoryIds],
    })
    return entryPage(id)
  }
  if (kind === 'budget' && categoryId && from && amountCents !== null)
    await writes.budget({ categoryId, month: from, cents: amountCents })
  else if (kind === 'top_up' && envelopeId && accountId && amountCents !== null)
    await writes.move({
      accountId,
      fromEnvelopeId: null,
      toEnvelopeId: envelopeId,
      amountCents,
    })
  // Never said saved when nothing was sent.
  else throw new Error('An incomplete entry')
  return entryPage(envelopeId)
}
