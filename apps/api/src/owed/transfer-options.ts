import { and, eq, inArray, ne } from 'drizzle-orm'
import { leftCents } from '#/common/receivable-state.rules'
import { contactsTable, receivablesTable } from '#/database/schema'
import type { ReceivableDirection } from '#/database/schema/domain-enums'
import type { LinkedService } from './linked/linked.service'
import {
  type Executor,
  type Line,
  type ReceivableRow,
  receivableRows,
  toReceivables,
} from './owed-store'
import { labelMatches, suggestRepayment } from './suggest'

const NOBODY = '00000000-0000-0000-0000-000000000000'

/** The transfer whose options are listed, saved or not yet (#1833). */
export interface OptionsTransfer {
  /** Signed cents: their sign says the direction. */
  amountCents: number
  /** What is still free to link, positive cents. */
  availableCents: number
  /** Its labels, matched with the contacts' bank words. */
  labels: readonly string[]
  /** The saved transfer: what it holds itself is not listed. */
  transactionId?: string
}

/**
 * What a transfer can repay: the people with something open in its direction
 * (the one whose bank words match its label first), one person's open items
 * oldest first, and the suggestion to tick.
 */
export async function transferOptions(
  { db, linked }: { db: Executor; linked: LinkedService },
  transfer: OptionsTransfer,
  {
    contactId,
    aheadContactIds = [],
  }: { contactId?: string; aheadContactIds?: readonly string[] } = {},
) {
  const { transactionId } = transfer
  const direction: ReceivableDirection =
    transfer.amountCents > 0 ? 'owed_to_me' : 'i_owe'
  const open = (
    await receivableRows(
      db,
      and(
        eq(receivablesTable.direction, direction),
        transactionId
          ? ne(receivablesTable.transactionId, transactionId)
          : undefined,
      ),
    )
  ).filter((row) => leftCents(row) > 0)
  const contacts = await db
    .select()
    .from(contactsTable)
    .where(
      inArray(contactsTable.id, [
        ...new Set(open.map((row) => row.contactId)),
        ...(contactId ? [contactId] : []),
        ...(direction === 'owed_to_me' ? aheadContactIds : []),
        NOBODY,
      ]),
    )
  const options = rankContacts(contacts, open, transfer.labels)
  const selected = contactId ?? options[0]?.id ?? null
  const items = selected
    ? await toReceivables(
        linked,
        db,
        open
          .filter((row) => row.contactId === selected)
          .sort(
            (a, b) =>
              a.bookingDate.localeCompare(b.bookingDate) ||
              a.id.localeCompare(b.id),
          ),
      )
    : []
  const suggestion = suggestRepayment(
    transfer.availableCents,
    items.map((item) => ({
      id: item.id,
      date: item.bookingDate,
      leftCents: item.leftCents,
    })),
  )
  return {
    direction,
    amountCents: Math.abs(transfer.amountCents),
    availableCents: transfer.availableCents,
    contacts: options,
    contactId: selected,
    items,
    suggestion: suggestion.links,
    exact: suggestion.exact,
  }
}

/** People with money open in a transfer's direction, the matched ones first. */
function rankContacts(
  contacts: (typeof contactsTable.$inferSelect)[],
  open: readonly ReceivableRow[],
  labels: readonly string[],
) {
  const owedBy = new Map<string, number>()
  for (const row of open) {
    owedBy.set(row.contactId, (owedBy.get(row.contactId) ?? 0) + leftCents(row))
  }
  return contacts
    .map((c) => ({
      id: c.id,
      name: c.name,
      owedCents: owedBy.get(c.id) ?? 0,
      matched: labels.some((label) => labelMatches(label, c.matchLabels)),
    }))
    .sort(
      (a, b) =>
        Number(b.matched) - Number(a.matched) ||
        b.owedCents - a.owedCents ||
        a.name.localeCompare(b.name, 'fr'),
    )
}

/** The labels a saved transfer is matched by. */
export const labelsOf = (line: Line) => [line.rawLabel, line.label]
