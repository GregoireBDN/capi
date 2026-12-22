import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  type SQL,
  sql,
} from 'drizzle-orm'
import { addMonths, parisToday, monthOf } from '#/common/calendar'
import type { DatabaseService } from '#/database/database.service'
import {
  contactsTable,
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
  recurringItemsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import type {
  ChargeAdvanceDto,
  LinkAdvanceDto,
  LinkAdvanceResultDto,
} from './dto/advance.dto'
import type {
  ExpectedRepaymentDto,
  RepaymentSuggestionDto,
} from './dto/owed.dto'
import type { PayAheadOptionsDto } from './dto/expected.dto'
import {
  type Advance,
  type ChargeReceivable,
  expectedRepayments,
  type SharedRecurringItem,
} from './expected.rules'
import type { LinkedService } from './linked/linked.service'
import {
  type Db,
  type Executor,
  type Line,
  lockLine,
  receivableRows,
  writeOwed,
} from './owed-store'
import { learnedRepaymentDays } from './learned-days'
import { usedOnLine } from './line-usage'
import { repaymentDayOf } from './repayment-day.rules'
import { labelMatches } from './suggest'

/** How far back money in is offered to pay ahead, and how many. */
const PAY_AHEAD_DAYS = 60
const PAY_AHEAD_MONEY_IN = 5

/** What it reads of the confirmed recurring items (`RecurringService`). */
interface RecurringItems {
  list(
    status: 'confirmed',
    today: string,
  ): Promise<
    readonly (Omit<
      SharedRecurringItem,
      'contactId' | 'contactName' | 'repaymentDay' | 'share' | 'shareFrom'
    > & { direction: string })[]
  >
}

/**
 * The repayments expected from the recurring items shared with a contact
 * (#359), and the shares paid ahead for the charges still expected (#1038,
 * « réglé d'avance »). Part of « Argent dû », built by `OwedService`.
 */
export class ExpectedService {
  constructor(
    private readonly database: DatabaseService,
    private readonly recurring: RecurringItems,
    private readonly linked: LinkedService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  /**
   * A month's repayments expected from the recurring items shared with a
   * contact, from their booked charges and the ones still expected (what
   * was paid ahead for those counted as received).
   */
  async expected(
    month: string,
    today: string = parisToday(),
    executor: Executor = this.db,
  ): Promise<ExpectedRepaymentDto[]> {
    const items = await this.sharedItems(executor, today)
    if (items.length === 0) return []
    const transactionIds = items.flatMap((item) =>
      item.occurrences
        .filter((o) => o.date.startsWith(month))
        .map((o) => o.transactionId),
    )
    const receivables =
      transactionIds.length === 0
        ? []
        : await receivableRows(
            executor,
            and(
              inArray(receivablesTable.transactionId, transactionIds),
              eq(receivablesTable.direction, 'owed_to_me'),
            ),
          )
    const byCharge = new Map<string, ChargeReceivable>(
      receivables.map((row) => [
        `${row.transactionId}|${row.contactId}`,
        {
          id: row.id,
          amountCents: row.amountCents,
          repaidCents: row.repaidCents,
          forgivenCents: row.forgivenCents,
        },
      ]),
    )
    const advances = await this.advancesOfMonth(executor, month)
    return expectedRepayments({
      items,
      month,
      receivableOf: (transactionId, contactId) =>
        byCharge.get(`${transactionId}|${contactId}`),
      advancesOf: (itemId, contactId) =>
        advances.get(`${itemId}|${contactId}`) ?? [],
    })
  }

  /** The confirmed debits shared with a contact, with their charges. */
  private async sharedItems(
    executor: Executor,
    today: string,
  ): Promise<SharedRecurringItem[]> {
    const shared = await executor
      .select({
        id: recurringItemsTable.id,
        contactId: recurringItemsTable.shareContactId,
        bps: recurringItemsTable.shareBps,
        amountCents: recurringItemsTable.shareAmountCents,
        from: recurringItemsTable.shareFrom,
        contactName: contactsTable.name,
        repaymentDay: contactsTable.repaymentDay,
      })
      .from(recurringItemsTable)
      .innerJoin(
        contactsTable,
        eq(contactsTable.id, recurringItemsTable.shareContactId),
      )
      .where(eq(recurringItemsTable.status, 'confirmed'))
    if (shared.length === 0) return []
    const learned = await learnedRepaymentDays(executor, today)
    const byId = new Map(shared.map((item) => [item.id, item]))
    return (await this.recurring.list('confirmed', today))
      .filter((item) => byId.has(item.id) && item.direction === 'debit')
      .map((item): SharedRecurringItem => {
        const share = byId.get(item.id)!
        return {
          id: item.id,
          name: item.name,
          accountId: item.accountId,
          contactId: share.contactId!,
          contactName: share.contactName,
          repaymentDay: repaymentDayOf(
            learned.get(share.contactId!),
            share.repaymentDay,
          ),
          share: { bps: share.bps, amountCents: share.amountCents },
          shareFrom: share.from!,
          typicalAmountCents: item.typicalAmountCents,
          nextExpectedDate: item.nextExpectedDate,
          active: item.active,
          endedOn: item.endedOn,
          categoryColor: item.categoryColor,
          categoryIcon: item.categoryIcon,
          occurrences: item.occurrences,
        }
      })
  }

  /** What was paid ahead for each item's charge of `month`, oldest first. */
  private async advancesOfMonth(
    executor: Executor,
    month: string,
  ): Promise<Map<string, Advance[]>> {
    const a = receivableAdvancesTable
    const rows = await executor
      .select()
      .from(a)
      .where(eq(a.dueMonth, `${month}-01`))
      .orderBy(asc(a.paidOn), asc(a.createdAt), asc(a.id))
    const result = new Map<string, Advance[]>()
    for (const row of rows) {
      const key = `${row.recurringItemId}|${row.contactId}`
      result.set(key, [...(result.get(key) ?? []), toAdvance(row)])
    }
    return result
  }

  /**
   * The charges money in can still pay ahead: shared charges not booked
   * yet, this month and next, with room left (one contact's when given).
   */
  async payableAhead(
    today: string = parisToday(),
    contactId?: string,
  ): Promise<ExpectedRepaymentDto[]> {
    const month = monthOf(today)
    const next = addMonths(`${month}-01`, 1).slice(0, 7)
    const [now, later] = await Promise.all([
      this.expected(month, today),
      this.expected(next, today),
    ])
    return [...now, ...later].filter(
      (item) =>
        (contactId === undefined || item.contactId === contactId) &&
        item.receivableId === null &&
        item.expectedCents > item.receivedCents,
    )
  }

  /**
   * « Régler d'avance » on a person's page (#1070): their shared charges not
   * booked yet, this month and next, and their money in of the last 60
   * days linked to nothing (labels matching their bank words), newest first.
   */
  async payAheadOptions(
    contactId: string,
    now: Date = new Date(),
  ): Promise<PayAheadOptionsDto> {
    const today = parisToday(now)
    const charges = await this.payableAhead(today, contactId)
    const [contact] = await this.db
      .select({ matchLabels: contactsTable.matchLabels })
      .from(contactsTable)
      .where(eq(contactsTable.id, contactId))
    const words = contact?.matchLabels ?? []
    if (charges.length === 0 || words.length === 0) {
      return { charges, moneyIn: [] }
    }
    const moneyIn = (await this.unlinkedMoneyIn(PAY_AHEAD_DAYS, today))
      .filter((row) => labelMatches(row.rawLabel, words))
      .slice(0, PAY_AHEAD_MONEY_IN)
      .map((row) => ({
        transactionId: row.id,
        bookingDate: row.bookingDate,
        label: row.merchant ?? row.rawLabel,
        amountCents: row.amountCents,
      }))
    return { charges, moneyIn }
  }

  /**
   * « Réglé d'avance ? » in the review queue (#1038, the owner's « C ·
   * Proposé tout seul »): money in of the last `days` days, linked to
   * nothing, whose label matches a contact's bank words and whose amount is
   * exactly what is left of that contact's shared charges not booked yet.
   * `skip` are the transfers already suggested as repayments.
   */
  async advanceSuggestions(
    days: number,
    skip: ReadonlySet<string>,
    now: Date = new Date(),
  ): Promise<RepaymentSuggestionDto[]> {
    const today = parisToday(now)
    const ahead = await this.payableAhead(today)
    if (ahead.length === 0) return []
    const contactIds = [...new Set(ahead.map((item) => item.contactId))]
    const contacts = (
      await this.db
        .select()
        .from(contactsTable)
        .where(
          and(
            inArray(contactsTable.id, contactIds),
            isNull(contactsTable.archivedAt),
          ),
        )
    ).filter((c) => c.matchLabels.length > 0)
    if (contacts.length === 0) return []
    const candidates = await this.unlinkedMoneyIn(days, today)
    const result: RepaymentSuggestionDto[] = []
    const suggested = new Set<string>()
    for (const row of candidates) {
      if (skip.has(row.id)) continue
      const contact = contacts.find(
        (c) =>
          !suggested.has(c.id) && labelMatches(row.rawLabel, c.matchLabels),
      )
      if (!contact) continue
      const charges = ahead.filter((item) => item.contactId === contact.id)
      const left = (item: ExpectedRepaymentDto) =>
        item.expectedCents - item.receivedCents
      const total = charges.reduce((sum, item) => sum + left(item), 0)
      // Exactly this month's, or this month's and next month's.
      const month = monthOf(today)
      const thisMonth = charges.filter((item) => item.month === month)
      const thisTotal = thisMonth.reduce((sum, item) => sum + left(item), 0)
      const picked =
        thisTotal === row.amountCents && thisMonth.length > 0
          ? thisMonth
          : total === row.amountCents
            ? charges
            : null
      if (!picked) continue
      suggested.add(contact.id)
      result.push({
        transactionId: row.id,
        bookingDate: row.bookingDate,
        label: row.merchant ?? row.rawLabel,
        amountCents: row.amountCents,
        direction: 'owed_to_me',
        contactId: contact.id,
        contactName: contact.name,
        links: [],
        charges: picked,
      })
    }
    return result
  }

  /** Money in of the last `days` days, linked to nothing, newest first. */
  unlinkedMoneyIn(days: number, today: string) {
    const t = transactionsTable
    return this.db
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
          gt(t.amountCents, 0),
          gte(t.bookingDate, sql`(${today}::date - ${days}::int)`),
          sql`not exists (select 1 from ${receivablePaymentsTable} where ${receivablePaymentsTable.transactionId} = ${t.id})`,
          sql`not exists (select 1 from ${receivableAdvancesTable} where ${receivableAdvancesTable.transactionId} = ${t.id})`,
          sql`not exists (select 1 from ${receivablesTable} where ${receivablesTable.transactionId} = ${t.id})`,
          sql`not exists (select 1 from ${transactionSplitsTable} where ${transactionSplitsTable.transactionId} = ${t.id})`,
        ),
      )
      .orderBy(desc(t.bookingDate), desc(t.id))
  }

  /**
   * Links money in (or « Réglé autrement ») to a contact's shared charges
   * still expected (#1038): each part at most their share less what is
   * already paid ahead, all of them within the transfer. The linked part is
   * neither income nor spending; it becomes the charge's repayment once the
   * charge is booked.
   */
  async linkAdvance(
    dto: LinkAdvanceDto,
    now: Date = new Date(),
  ): Promise<LinkAdvanceResultDto> {
    const keys = dto.items.map((i) => `${i.recurringItemId}|${i.month}`)
    if (new Set(keys).size !== keys.length) {
      throw new BadRequestException('A charge is listed twice')
    }
    const today = parisToday(now)
    if (dto.items.some((item) => item.month < monthOf(today))) {
      throw new BadRequestException('A charge of a past month is not ahead')
    }
    return writeOwed(this.database, this.linked, async (tx) => {
      const months = [...new Set(dto.items.map((item) => item.month))]
      const expected = (
        await Promise.all(months.map((m) => this.expected(m, today, tx)))
      ).flat()
      const rows = dto.items.map((item) => {
        const charge = expected.find(
          (e) =>
            e.recurringItemId === item.recurringItemId &&
            e.month === item.month,
        )
        if (!charge) {
          throw new BadRequestException(
            'No shared charge of this item is expected that month',
          )
        }
        if (charge.receivableId !== null) {
          throw new ConflictException(
            'The charge is booked: link the repayment to it instead',
          )
        }
        if (item.amountCents > charge.expectedCents - charge.receivedCents) {
          throw new BadRequestException(
            'The advance exceeds what is left on a charge',
          )
        }
        return { item, contactId: charge.contactId }
      })
      if (new Set(rows.map((row) => row.contactId)).size > 1) {
        throw new BadRequestException('One advance pays one person’s charges')
      }
      const linkedCents = dto.items.reduce((sum, i) => sum + i.amountCents, 0)

      const { line, paidOn } = await transferOf(tx, dto, { linkedCents, today })
      const inserted = await tx
        .insert(receivableAdvancesTable)
        .values(
          rows.map(({ item, contactId }) => ({
            contactId,
            recurringItemId: item.recurringItemId,
            dueMonth: `${item.month}-01`,
            transactionId: line?.transactionId ?? null,
            splitId: line?.splitId ?? null,
            amountCents: item.amountCents,
            paidOn,
          })),
        )
        .returning()
      return { advances: inserted.map(toAdvance), linkedCents }
    })
  }

  /** What a transfer paid ahead, each with its charge. */
  advancesOfTransfer(transactionId: string): Promise<ChargeAdvanceDto[]> {
    return this.withCharges(
      eq(receivableAdvancesTable.transactionId, transactionId),
    )
  }

  /** Unlinks advances paid with a transaction (the editor's save). */
  async deleteAdvancesOf(transactionId: string, ids: string[]): Promise<void> {
    const a = receivableAdvancesTable
    const deleted = await this.db
      .delete(a)
      .where(and(eq(a.transactionId, transactionId), inArray(a.id, ids)))
      .returning({ id: a.id })
    if (deleted.length !== ids.length) {
      throw new BadRequestException(
        'An advance to unlink must be paid with this transaction',
      )
    }
  }

  /** Unlinks an advance not used yet: the transfer counts as before. */
  async deleteAdvance(id: string): Promise<void> {
    const deleted = await this.db
      .delete(receivableAdvancesTable)
      .where(eq(receivableAdvancesTable.id, id))
      .returning({ id: receivableAdvancesTable.id })
    if (deleted.length === 0) throw new NotFoundException('Advance not found')
  }

  /** A person's page: this month's expected and what is held for them. */
  async ofContact(
    contactId: string,
    today: string,
  ): Promise<{
    expected: ExpectedRepaymentDto[]
    heldAdvances: ChargeAdvanceDto[]
  }> {
    const month = await this.expected(monthOf(today), today)
    return {
      expected: month.filter((item) => item.contactId === contactId),
      heldAdvances: await this.heldAdvances(contactId, today),
    }
  }

  /**
   * What was paid ahead to a contact for charges whose month is over
   * without the charge being booked: money held for them (#1038).
   */
  heldAdvances(
    contactId: string,
    today: string = parisToday(),
  ): Promise<ChargeAdvanceDto[]> {
    const a = receivableAdvancesTable
    return this.withCharges(
      and(eq(a.contactId, contactId), lt(a.dueMonth, `${monthOf(today)}-01`)),
    )
  }

  private async withCharges(
    where: SQL | undefined,
  ): Promise<ChargeAdvanceDto[]> {
    const a = receivableAdvancesTable
    const rows = await this.db
      .select({ advance: a, name: recurringItemsTable.name })
      .from(a)
      .innerJoin(
        recurringItemsTable,
        eq(recurringItemsTable.id, a.recurringItemId),
      )
      .where(where)
      .orderBy(asc(a.dueMonth), asc(a.paidOn), asc(a.id))
    return rows.map(({ advance, name }) => ({
      ...toAdvance(advance),
      recurringItemId: advance.recurringItemId,
      name: name ?? '',
      month: monthOf(advance.dueMonth),
    }))
  }
}

function toAdvance(row: typeof receivableAdvancesTable.$inferSelect): Advance {
  return {
    id: row.id,
    amountCents: row.amountCents,
    transactionId: row.transactionId,
    paidOn: row.paidOn,
  }
}

/**
 * The transfer an advance comes with (money in on an account with room
 * left for it) and its day, or « Réglé autrement » on `paidOn`.
 */
async function transferOf(
  tx: Executor,
  dto: LinkAdvanceDto,
  { linkedCents, today }: { linkedCents: number; today: string },
): Promise<{ line: Line | null; paidOn: string }> {
  if (dto.transactionId !== undefined) {
    const line = await lockLine(tx, dto.transactionId, dto.splitId)
    if (line.accountId === null || line.amountCents <= 0) {
      throw new BadRequestException(
        'Only money in on an account pays a share ahead',
      )
    }
    const available = line.amountCents - (await usedOnLine(tx, line))
    if (linkedCents > available) {
      throw new BadRequestException('The advance exceeds the transfer')
    }
    return { line, paidOn: line.bookingDate }
  }
  if (dto.splitId !== undefined) {
    throw new BadRequestException('splitId needs a transactionId')
  }
  const paidOn = dto.paidOn ?? today
  if (paidOn > today) {
    throw new BadRequestException('paidOn cannot be in the future')
  }
  return { line: null, paidOn }
}
