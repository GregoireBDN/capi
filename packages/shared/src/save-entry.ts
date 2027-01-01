/**
 * Saves what the assistant prepared (#1675, #1929, #1936) through the routes of the
 * pages: the same bodies on the web and in the phone app.
 */

import { ACCOUNTS, OPERATIONS, OWED, SUBSCRIPTIONS } from './prepared-entry'
import type { PreparedEntry } from './prepared-entry'
import { monthOf } from './calendar'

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
  /** The subscription that stops. */
  readonly itemId: string | null
  readonly fuelShareId: string | null
  readonly carId: string | null
  /** Kept with a new value: the page would lose what is left out. */
  readonly contributionsCents: number | null
  readonly note: string | null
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
  /** The first day without it. */
  cancellation: (itemId: string, body: { endedOn: string }) => Promise<unknown>
  filing: (
    transactionId: string,
    body: { categoryId: string },
  ) => Promise<unknown>
  trip: (
    fuelShareId: string,
    body: { carId: string; tripOn: string; km: number },
  ) => Promise<unknown>
  /** « Au km »: one more of a usual trip, in its month. */
  usualTrip: (
    fuelShareId: string,
    body: { habitId: string; month: string },
  ) => Promise<unknown>
  value: (
    accountId: string,
    date: string,
    body: {
      valueCents: number
      contributionsCents: number | null
      note: string | null
    },
  ) => Promise<unknown>
  /** Sent twice, it is noted once: each app gives it a key. */
  debt: (
    body: {
      billCents: number
      partCents: number
      categoryId: string
      bookingDate: string
      label?: string
    } & Payer,
  ) => Promise<unknown>
}

type Payer = { contactId: string } | { contactName: string }

type ShareBody = { amountCents: number } & Payer

/** The operation is in, its sharing is not: the key sends it again. */
export class NotSharedError extends Error {
  readonly said = 'Ajoutée, mais pas encore partagée. Réessayez'
}

const payerOf = ({ personId, name }: PreparedEntry['shares'][number]): Payer =>
  personId ? { contactId: personId } : { contactName: name }

const sharesBody = ({ shares }: PreparedEntry) => ({
  shares: shares.map(
    (share): ShareBody => ({
      ...payerOf(share),
      amountCents: share.amountCents,
    }),
  ),
})

/** Never said saved when nothing was sent. */
function needed<T>(value: T | null): T {
  if (value === null) throw new Error('An incomplete entry')
  return value
}

/** Their page; the list for someone new, or several people. */
const owedPage = ({ shares }: PreparedEntry): string => {
  const id = shares.length === 1 ? shares[0].personId : null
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

async function saveTrip<TIcon extends string>(
  entry: SavedEntry<TIcon>,
  writes: EntryWrites<TIcon>,
): Promise<string> {
  const shareId = needed(entry.fuelShareId)
  const day = needed(entry.date)
  if (entry.habitId)
    await writes.usualTrip(shareId, {
      habitId: entry.habitId,
      month: monthOf(day),
    })
  else
    await writes.trip(shareId, {
      carId: needed(entry.carId),
      tripOn: day,
      km: needed(entry.km),
    })
  return owedPage(entry)
}

async function saveDebt<TIcon extends string>(
  entry: SavedEntry<TIcon>,
  writes: EntryWrites<TIcon>,
): Promise<string> {
  await writes.debt({
    ...payerOf(needed(entry.shares.at(0) ?? null)),
    billCents: needed(entry.billCents),
    partCents: needed(entry.amountCents),
    categoryId: needed(entry.categoryId),
    bookingDate: needed(entry.date),
    ...(entry.label && { label: entry.label }),
  })
  return owedPage(entry)
}

async function saveValue<TIcon extends string>(
  entry: SavedEntry<TIcon>,
  writes: EntryWrites<TIcon>,
): Promise<string> {
  const accountId = needed(entry.accountId)
  await writes.value(accountId, needed(entry.date), {
    valueCents: needed(entry.amountCents),
    contributionsCents: entry.contributionsCents,
    note: entry.note,
  })
  return `${ACCOUNTS}/${accountId}`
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
    case 'trip':
      return saveTrip(entry, writes)
    case 'debt':
      return saveDebt(entry, writes)
    case 'value':
      return saveValue(entry, writes)
    case 'cancellation':
      await writes.cancellation(needed(entry.itemId), {
        endedOn: needed(entry.dueDate),
      })
      return SUBSCRIPTIONS
    case 'filing':
      await writes.filing(needed(entry.transactionId), {
        categoryId: needed(entry.categoryId),
      })
      return OPERATIONS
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
