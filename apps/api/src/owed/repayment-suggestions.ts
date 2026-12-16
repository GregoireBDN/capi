import { and, desc, gte, isNotNull, isNull, sql } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import {
  contactsTable,
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import type { ReceivableDirection } from '#/database/schema/domain-enums'
import type { RepaymentSuggestionDto } from './dto/owed.dto'
import { type Db, receivableRows } from './owed-store'
import { leftCents } from '#/common/receivable-state.rules'
import { labelMatches, suggestRepayment } from './suggest'

/** Days back the review queue looks for repayment transfers. */
export const SUGGESTION_DAYS = 60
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
  const contacts = (
    await db
      .select()
      .from(contactsTable)
      .where(isNull(contactsTable.archivedAt))
  ).filter((c) => c.matchLabels.length > 0)
  if (contacts.length === 0) return []
  const open = (await receivableRows(db)).filter((row) => leftCents(row) > 0)
  if (open.length === 0) return []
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
    .where(
      and(
        isNotNull(t.accountId),
        gte(t.bookingDate, sql`(${today}::date - ${SUGGESTION_DAYS}::int)`),
        sql`not exists (select 1 from ${receivablePaymentsTable} where ${receivablePaymentsTable.transactionId} = ${t.id})`,
        sql`not exists (select 1 from ${receivableAdvancesTable} where ${receivableAdvancesTable.transactionId} = ${t.id})`,
        sql`not exists (select 1 from ${receivablesTable} where ${receivablesTable.transactionId} = ${t.id})`,
        sql`not exists (select 1 from ${transactionSplitsTable} where ${transactionSplitsTable.transactionId} = ${t.id})`,
      ),
    )
    .orderBy(desc(t.bookingDate), desc(t.id))
  const result: RepaymentSuggestionDto[] = []
  const taken = new Set<string>()
  for (const row of candidates) {
    if (result.length >= SUGGESTIONS_MAX) break
    const direction: ReceivableDirection =
      row.amountCents > 0 ? 'owed_to_me' : 'i_owe'
    const contact = contacts.find((c) =>
      labelMatches(row.rawLabel, c.matchLabels),
    )
    if (!contact) continue
    const items = open.filter(
      (item) =>
        item.contactId === contact.id &&
        item.direction === direction &&
        item.bookingDate <= row.bookingDate &&
        !taken.has(item.id),
    )
    const suggestion = suggestRepayment(
      Math.abs(row.amountCents),
      items.map((item) => ({
        id: item.id,
        date: item.bookingDate,
        leftCents: leftCents(item),
      })),
    )
    if (!suggestion.exact) continue
    for (const link of suggestion.links) taken.add(link.receivableId)
    result.push({
      transactionId: row.id,
      bookingDate: row.bookingDate,
      label: row.merchant ?? row.rawLabel,
      amountCents: row.amountCents,
      direction,
      contactId: contact.id,
      contactName: contact.name,
      links: suggestion.links,
      charges: [],
    })
  }
  return result
}
