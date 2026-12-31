import { and, desc, isNotNull, isNull } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import { contactsTable, transactionsTable } from '#/database/schema'
import type { ReceivableDirection } from '#/database/schema/domain-enums'
import type { RepaymentSuggestionDto } from './dto/owed.dto'
import {
  type Db,
  type Executor,
  type ReceivableRow,
  itemLabels,
  receivableRows,
} from './owed-store'
import { leftCents } from '#/common/receivable-state.rules'
import {
  linkedToNothing,
  recentEnough,
  SUGGESTION_DAYS,
} from './repayments-to-link'
import { labelMatches, suggestRepayment } from './suggest'

export { SUGGESTION_DAYS }
/** Repayment suggestions listed at most. */
const SUGGESTIONS_MAX = 20

/**
 * Repayments to confirm in the review queue (« Remboursement de Camille
 * ? »): transfers of the last `SUGGESTION_DAYS` days not linked yet, whose
 * label matches a contact's bank words and whose amount is exactly some of
 * that contact's open items in its direction.
 */
export async function repaymentSuggestions(
  db: Db,
  now: Date = new Date(),
): Promise<RepaymentSuggestionDto[]> {
  const book = await repaymentBook(db)
  if (!book) return []
  const today = parisToday(now)
  const t = transactionsTable
  const candidates = await db
    .select({
      id: t.id,
      bookingDate: t.bookingDate,
      amountCents: t.amountCents,
      rawLabel: t.rawLabel,
      merchant: t.merchant,
    })
    .from(t)
    .where(and(isNotNull(t.accountId), recentEnough(today), linkedToNothing()))
    .orderBy(desc(t.bookingDate), desc(t.id))
  return matchRepayments(book, candidates, SUGGESTIONS_MAX).map(
    ({ movement, direction, contact, links }) => ({
      transactionId: movement.id,
      bookingDate: movement.bookingDate,
      label: movement.merchant ?? movement.rawLabel,
      amountCents: movement.amountCents,
      direction,
      contactId: contact.id,
      contactName: contact.name,
      links,
      charges: [],
    }),
  )
}

/** What the matching reads: who has bank words, and what is open. */
interface RepaymentBook {
  contacts: (typeof contactsTable.$inferSelect)[]
  open: ReceivableRow[]
}

/** Null when nobody can be recognised, or nothing is owed either way. */
async function repaymentBook(db: Executor): Promise<RepaymentBook | null> {
  const contacts = (
    await db
      .select()
      .from(contactsTable)
      .where(isNull(contactsTable.archivedAt))
  ).filter((c) => c.matchLabels.length > 0)
  if (contacts.length === 0) return null
  const open = (await receivableRows(db)).filter((row) => leftCents(row) > 0)
  return open.length === 0 ? null : { contacts, open }
}

/** A movement of money the matching reads, stored or still in a statement. */
interface Movement {
  bookingDate: string
  /** Signed cents. */
  amountCents: number
  rawLabel: string
}

/**
 * The movements that repay exactly some open items of the contact their
 * label names, at most `max`; an item is repaid once.
 */
function matchRepayments<T extends Movement>(
  { contacts, open }: RepaymentBook,
  movements: readonly T[],
  max: number,
) {
  const taken = new Set<string>()
  const found = []
  for (const movement of movements) {
    if (found.length >= max) break
    const direction: ReceivableDirection =
      movement.amountCents > 0 ? 'owed_to_me' : 'i_owe'
    const contact = contacts.find((c) =>
      labelMatches(movement.rawLabel, c.matchLabels),
    )
    if (!contact) continue
    const items = open.filter(
      (item) =>
        item.contactId === contact.id &&
        item.direction === direction &&
        item.bookingDate <= movement.bookingDate &&
        !taken.has(item.id),
    )
    const { exact, links } = suggestRepayment(
      Math.abs(movement.amountCents),
      items.map((item) => ({
        id: item.id,
        date: item.bookingDate,
        leftCents: leftCents(item),
      })),
    )
    if (!exact) continue
    for (const link of links) taken.add(link.receivableId)
    found.push({ movement, direction, contact, links })
  }
  return found
}

/** A row of a statement that repays exactly what is open (#1833). */
export interface RowRepayment {
  contactId: string
  contactName: string
  links: { receivableId: string; amountCents: number; label: string }[]
}

/**
 * The same matching for rows of a statement not written yet (#1833), by row
 * index, each link with the name of what it repays.
 */
export async function rowRepayments(
  db: Executor,
  rows: readonly (Movement & { index: number })[],
): Promise<Map<number, RowRepayment>> {
  const book = rows.length > 0 ? await repaymentBook(db) : null
  if (!book) return new Map()
  const found = matchRepayments(book, rows, SUGGESTIONS_MAX)
  const labels = await itemLabels(
    db,
    found.flatMap(({ links }) => links).map((link) => link.receivableId),
  )
  return new Map(
    found.map(({ movement, contact, links }) => [
      movement.index,
      {
        contactId: contact.id,
        contactName: contact.name,
        links: links.map((link) => ({
          ...link,
          label: labels.get(link.receivableId) ?? '',
        })),
      },
    ]),
  )
}
