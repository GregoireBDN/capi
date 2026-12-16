import { Inject, Injectable, Optional } from '@nestjs/common'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import { AfterImportHooks } from '#/common/hooks/after-import'
import { DatabaseService } from '#/database/database.service'
import { contactsTable, receivablesTable } from '#/database/schema'
import { OwedService } from './owed.service'
import { receivableRows } from './owed-store'
import { SUGGESTION_DAYS } from './repayment-suggestions'
import { leftCents } from '#/common/receivable-state.rules'
import { labelMatches } from './suggest'

/** A part of money in: what it settles, at most what is left of it. */
interface Part<T> {
  item: T
  amountCents: number
}

/**
 * Hands `cents` out over `items` in their order, each at most its own
 * `leftOf`; returns the parts and what is left of `cents`.
 */
export function spread<T>(
  cents: number,
  items: readonly T[],
  leftOf: (item: T) => number,
): { parts: Part<T>[]; restCents: number } {
  const parts: Part<T>[] = []
  let rest = cents
  for (const item of items) {
    if (rest <= 0) break
    const amountCents = Math.min(rest, leftOf(item))
    if (amountCents <= 0) continue
    parts.push({ item, amountCents })
    rest -= amountCents
  }
  return { parts, restCents: rest }
}

/**
 * « Toujours régler d'avance » (#1070): for each contact who asked for it,
 * their money in of the last days, linked to nothing and matching their bank
 * words, oldest first, repays what they owe (oldest items first), then pays
 * their shared charges to come ahead (this month's, then next month's,
 * earliest first). What is still left of a transfer stays in its category.
 * Each link is written like the owner's own (`linkRepayment`,
 * `linkAdvance`), in its own transaction: one that fails leaves the others.
 * Runs after each bank import (`AfterImportHooks`) and for one contact when
 * it is turned on.
 */
@Injectable()
export class PayAheadService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(OwedService) private readonly owed: OwedService,
    @Optional() afterImport?: AfterImportHooks,
  ) {
    afterImport?.add(() => this.run())
  }

  private get expected() {
    return this.owed.expectedRepayments
  }

  /** Links what it can; returns how many cents were linked. */
  async run(
    now: Date = new Date(),
    contactIds?: readonly string[],
  ): Promise<number> {
    const today = parisToday(now)
    const contacts = (
      await this.database.db
        .select({ id: contactsTable.id, words: contactsTable.matchLabels })
        .from(contactsTable)
        .where(
          and(
            eq(contactsTable.alwaysPayAhead, true),
            isNull(contactsTable.archivedAt),
            contactIds ? inArray(contactsTable.id, [...contactIds]) : undefined,
          ),
        )
    ).filter((contact) => contact.words.length > 0)
    if (contacts.length === 0) return 0
    const moneyIn = (
      await this.expected.unlinkedMoneyIn(SUGGESTION_DAYS, today)
    ).reverse()
    let linked = 0
    for (const row of moneyIn) {
      const contact = contacts.find((c) => labelMatches(row.rawLabel, c.words))
      if (!contact) continue
      linked += await this.linkOne(row, { contactId: contact.id, today, now })
    }
    return linked
  }

  private async linkOne(
    row: { id: string; amountCents: number },
    { contactId, today, now }: { contactId: string; today: string; now: Date },
  ): Promise<number> {
    const open = (
      await receivableRows(
        this.database.db,
        and(
          eq(receivablesTable.contactId, contactId),
          eq(receivablesTable.direction, 'owed_to_me'),
        ),
      )
    )
      .filter((item) => leftCents(item) > 0)
      .sort(
        (a, b) =>
          a.bookingDate.localeCompare(b.bookingDate) ||
          a.id.localeCompare(b.id),
      )
    const owed = spread(row.amountCents, open, leftCents)
    let linked = 0
    try {
      if (owed.parts.length > 0) {
        await this.owed.linkRepayment(
          {
            transactionId: row.id,
            items: owed.parts.map((part) => ({
              receivableId: part.item.id,
              amountCents: part.amountCents,
            })),
          },
          now,
        )
        linked += row.amountCents - owed.restCents
      }
      if (owed.restCents === 0) return linked
      const charges = (await this.expected.payableAhead(today, contactId)).sort(
        (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name),
      )
      const ahead = spread(
        owed.restCents,
        charges,
        (charge) => charge.expectedCents - charge.receivedCents,
      )
      if (ahead.parts.length === 0) return linked
      const result = await this.expected.linkAdvance(
        {
          transactionId: row.id,
          items: ahead.parts.map((part) => ({
            recurringItemId: part.item.recurringItemId,
            month: part.item.month,
            amountCents: part.amountCents,
          })),
        },
        now,
      )
      return linked + result.linkedCents
    } catch {
      // Refused (a rule of the database, a race): left for the owner.
      return linked
    }
  }
}
