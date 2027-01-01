/**
 * Saves what the assistant prepared (#1675, #1929) through the routes of the
 * pages: the same bodies on the web and in the phone app.
 */

import { OPERATIONS, OWED } from './prepared-entry'
import type { PreparedEntry } from './prepared-entry'

/** Once saved, the page that has it. */
const entryPage = (envelopeId: string | null): string =>
  envelopeId === null ? '/budget' : `/envelopes/${envelopeId}`

/** All it takes to save one. */
export interface SavedEntry<TIcon extends string> extends PreparedEntry {
  readonly name: string
  /** What was said of an operation; null: its category's name. */
  readonly label: string | null
  /** Its category already shares it so: nothing more to send. */
  readonly isUsualShare: boolean
  /** What a repayment pays back. */
  readonly items: readonly {
    readonly receivableId: string
    readonly amountCents: number
  }[]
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
  /** The same card sent twice adds it once: each app gives it a key. */
  operation: (body: {
    amountCents: number
    direction: 'in' | 'out'
    categoryId: string
    bookingDate: string
    label: string | null
    accountId: string
  }) => Promise<{ readonly id: string }>
  share: (
    transactionId: string,
    body: { shares: ShareBody[] },
  ) => Promise<unknown>
  repayment: (body: {
    transactionId?: string
    paidOn?: string
    items: { receivableId: string; amountCents: number }[]
  }) => Promise<unknown>
}

type ShareBody = { amountCents: number } & (
  | { contactId: string }
  | { contactName: string }
)

/** The operation is in, its sharing is not: the key sends it again. */
export class NotSharedError extends Error {
  readonly said = 'Ajoutée, mais pas encore partagée. Réessayez'
}

const sharesBody = ({ shares }: PreparedEntry) => ({
  shares: shares.map(
    ({ personId, name, amountCents }): ShareBody =>
      personId
        ? { contactId: personId, amountCents }
        : { contactName: name, amountCents },
  ),
})

/** Never said saved when nothing was sent. */
function needed<T>(value: T | null): T {
  if (value === null) throw new Error('An incomplete entry')
  return value
}

/** Their page; the list for someone new. */
const owedPage = ({ shares }: PreparedEntry): string => {
  const id = shares.at(0)?.personId
  return id ? `${OWED}/${id}` : OWED
}

async function saveOperation<TIcon extends string>(
  entry: SavedEntry<TIcon>,
  writes: EntryWrites<TIcon>,
): Promise<string> {
  const { id } = await writes.operation({
    amountCents: needed(entry.amountCents),
    direction: entry.isMoneyIn ? 'in' : 'out',
    categoryId: needed(entry.categoryId),
    bookingDate: needed(entry.date),
    label: entry.label,
    accountId: needed(entry.accountId),
  })
  if (entry.shares.length > 0 && !entry.isUsualShare)
    try {
      await writes.share(id, sharesBody(entry))
    } catch (cause) {
      throw new NotSharedError('The sharing failed', { cause })
    }
  return OPERATIONS
}

async function saveEnvelope<TIcon extends string>(
  entry: SavedEntry<TIcon>,
  writes: EntryWrites<TIcon>,
): Promise<string> {
  const { id } = await writes.envelope({
    name: entry.name,
    icon: entry.icon,
    color: entry.color,
    targetCents: entry.amountCents,
    dueDate: entry.dueDate,
    categoryIds: [...entry.categoryIds],
  })
  return entryPage(id)
}

async function saveRepayment<TIcon extends string>(
  entry: SavedEntry<TIcon>,
  writes: EntryWrites<TIcon>,
): Promise<string> {
  if (entry.items.length === 0) throw new Error('An incomplete entry')
  await writes.repayment({
    ...(entry.transactionId
      ? { transactionId: entry.transactionId }
      : { paidOn: needed(entry.date) }),
    items: [...entry.items],
  })
  return owedPage(entry)
}

/** Saves it by its page's own route; gives the page that has it. */
export async function saveEntry<TIcon extends string>(
  entry: SavedEntry<TIcon>,
  writes: EntryWrites<TIcon>,
): Promise<string> {
  switch (entry.kind) {
    case 'operation':
      return saveOperation(entry, writes)
    case 'repayment':
      return saveRepayment(entry, writes)
    case 'envelope':
      return saveEnvelope(entry, writes)
    case 'share':
      if (entry.shares.length === 0) throw new Error('An incomplete entry')
      await writes.share(needed(entry.transactionId), sharesBody(entry))
      return owedPage(entry)
    case 'budget':
      await writes.budget({
        categoryId: needed(entry.categoryId),
        month: needed(entry.from),
        cents: needed(entry.amountCents),
      })
      return entryPage(null)
    case 'top_up':
      await writes.move({
        accountId: needed(entry.accountId),
        fromEnvelopeId: null,
        toEnvelopeId: needed(entry.envelopeId),
        amountCents: needed(entry.amountCents),
      })
      return entryPage(entry.envelopeId)
  }
}
