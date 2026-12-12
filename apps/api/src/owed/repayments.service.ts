import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  ne,
  sql,
} from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import {
  contactsTable,
  receivablePaymentsTable,
  receivablesTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import type { ReceivableDirection } from '#/database/schema/domain-enums'
import { parisToday } from '#/common/calendar'
import type {
  LinkRepaymentDto,
  LinkRepaymentResultDto,
  RepaymentOptionsDto,
  RepaymentSuggestionDto,
} from './dto/owed.dto'
import {
  LinkedService,
  MIRRORED_PAYMENT_MESSAGE,
} from './linked/linked.service'
import { giveWayToRepayment } from './linked/linked-settled'
import { OFFSET_PAYMENT_MESSAGE } from './offsets.service'
import {
  type Db,
  type Executor,
  type Line,
  linkedFromLine,
  lockLine,
  paidSubquery,
  receivableRows,
  syncLinked,
  toReceivables,
  type Tx,
  usedOnLine,
  writeOwed,
} from './owed-store'
import { leftCents } from './state'
import { labelMatches, suggestRepayment } from './suggest'

/** Days back the review queue looks for repayment transfers. */
export const SUGGESTION_DAYS = 60
/** Repayment suggestions listed at most. */
const SUGGESTIONS_MAX = 20

/**
 * Repayments of money owed (#359): linking a transfer (or « Réglé
 * autrement ») to items, unlinking it, what a transfer can repay, the review
 * queue's suggestions and the integrity checks' figures (#427). Part of
 * « Argent dû », built by `OwedService` (#814).
 */
@Injectable()
export class RepaymentsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly linked: LinkedService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  private write<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return writeOwed(this.database, this.linked, fn)
  }

  // --- Repayments -----------------------------------------------------------

  /**
   * Links a repayment to one or several items, partly or in full: an
   * incoming transfer for what is owed to the owner, an outgoing one for
   * what he owes, or « Réglé autrement » without a transfer. The linked
   * part settles the items (neither income nor spending); what is left of
   * the transfer stays in its own category. Nothing goes past the transfer
   * or past what is left on an item.
   */
  async linkRepayment(
    dto: LinkRepaymentDto,
    now: Date = new Date(),
  ): Promise<LinkRepaymentResultDto> {
    const ids = dto.items.map((item) => item.receivableId)
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('An item is listed twice')
    }
    const today = parisToday(now)
    const result = await this.write(async (tx) => {
      const rows = await receivableRows(tx, inArray(receivablesTable.id, ids), {
        lock: true,
      })
      if (rows.length !== ids.length) {
        throw new BadRequestException('receivableId does not match any item')
      }
      const directions = new Set(rows.map((row) => row.direction))
      if (directions.size > 1) {
        throw new BadRequestException(
          'One repayment settles items of one direction',
        )
      }
      const byId = new Map(rows.map((row) => [row.id, row]))
      for (const item of dto.items) {
        const row = byId.get(item.receivableId)!
        // What the linked person settled on their side gives way to a
        // repayment of the owner's own (#561).
        const short = item.amountCents - leftCents(row)
        if (short > 0) {
          row.repaidCents -= await giveWayToRepayment(
            tx,
            item.receivableId,
            short,
          )
        }
        if (item.amountCents > leftCents(row)) {
          throw new BadRequestException(
            'The repayment exceeds what is left on an item',
          )
        }
      }
      const linked = dto.items.reduce((sum, item) => sum + item.amountCents, 0)

      let paidOn: string
      let restCents: number | null = null
      let line: Line | null = null
      if (dto.transactionId !== undefined) {
        line = await lockLine(tx, dto.transactionId, dto.splitId)
        if (line.accountId === null) {
          throw new BadRequestException(
            'An expense paid by a contact cannot be a repayment',
          )
        }
        const direction: ReceivableDirection =
          line.amountCents > 0 ? 'owed_to_me' : 'i_owe'
        if (!directions.has(direction)) {
          throw new BadRequestException(
            line.amountCents > 0
              ? 'Money in repays what is owed to the owner'
              : 'Money out repays what the owner owes',
          )
        }
        if (rows.some((row) => row.transactionId === line!.transactionId)) {
          throw new BadRequestException('An expense cannot repay itself')
        }
        const available =
          Math.abs(line.amountCents) - (await usedOnLine(tx, line))
        if (linked > available) {
          throw new BadRequestException('The repayment exceeds the transfer')
        }
        paidOn = line.bookingDate
        restCents = available - linked
      } else {
        if (dto.splitId !== undefined) {
          throw new BadRequestException('splitId needs a transactionId')
        }
        paidOn = dto.paidOn ?? today
        if (paidOn > today) {
          throw new BadRequestException('paidOn cannot be in the future')
        }
      }
      const inserted = await tx
        .insert(receivablePaymentsTable)
        .values(
          dto.items.map((item) => ({
            receivableId: item.receivableId,
            transactionId: line?.transactionId ?? null,
            splitId: line?.splitId ?? null,
            amountCents: item.amountCents,
            paidOn,
            note: dto.note ?? null,
          })),
        )
        .returning()
      return {
        payments: inserted.map((p) => ({
          id: p.id,
          receivableId: p.receivableId,
          transactionId: p.transactionId,
          amountCents: p.amountCents,
          paidOn: p.paidOn,
          note: p.note,
          label: line?.label ?? null,
          offsetId: null,
          mirrored: false,
        })),
        linkedCents: linked,
        restCents,
      }
    })
    return result
  }

  /**
   * Unlinks a repayment (undo). One side of an offset is undone with the
   * offset only (409, `deleteOffset`).
   */
  async deletePayment(id: string): Promise<void> {
    const [payment] = await this.db
      .select({
        offsetId: receivablePaymentsTable.offsetId,
        mirrored: receivablePaymentsTable.mirrored,
      })
      .from(receivablePaymentsTable)
      .where(eq(receivablePaymentsTable.id, id))
    if (!payment) throw new NotFoundException('Payment not found')
    if (payment.mirrored) {
      throw new ConflictException(MIRRORED_PAYMENT_MESSAGE)
    }
    if (payment.offsetId !== null) {
      throw new ConflictException(OFFSET_PAYMENT_MESSAGE)
    }
    await this.db
      .delete(receivablePaymentsTable)
      .where(eq(receivablePaymentsTable.id, id))
    await syncLinked(this.database, this.linked, new Date())
  }

  /**
   * What a transfer can repay (« C'est un remboursement › », « Je
   * rembourse … › »): the people with something open in its direction (the
   * one whose bank words match its label first), that person's open items
   * oldest first, and the suggestion to tick.
   */
  async repaymentOptions(
    transactionId: string,
    contactId?: string,
    splitId?: string,
  ): Promise<RepaymentOptionsDto> {
    const line = await lockLine(this.db, transactionId, splitId, false)
    if (line.accountId === null) {
      throw new BadRequestException(
        'An expense paid by a contact cannot be a repayment',
      )
    }
    const direction: ReceivableDirection =
      line.amountCents > 0 ? 'owed_to_me' : 'i_owe'
    const used = await usedOnLine(this.db, line)
    const linkedCents = await linkedFromLine(this.db, line)
    const available = Math.max(0, Math.abs(line.amountCents) - used)

    const open = (
      await receivableRows(
        this.db,
        and(
          eq(receivablesTable.direction, direction),
          ne(receivablesTable.transactionId, transactionId),
        ),
      )
    ).filter((row) => leftCents(row) > 0)
    const contacts = await this.db
      .select()
      .from(contactsTable)
      .where(
        inArray(contactsTable.id, [
          ...new Set(open.map((row) => row.contactId)),
          ...(contactId ? [contactId] : []),
          '00000000-0000-0000-0000-000000000000',
        ]),
      )
    const owedBy = new Map<string, number>()
    for (const row of open) {
      owedBy.set(
        row.contactId,
        (owedBy.get(row.contactId) ?? 0) + leftCents(row),
      )
    }
    const options = contacts
      .map((c) => ({
        id: c.id,
        name: c.name,
        owedCents: owedBy.get(c.id) ?? 0,
        matched:
          labelMatches(line.rawLabel, c.matchLabels) ||
          labelMatches(line.label, c.matchLabels),
      }))
      .sort(
        (a, b) =>
          Number(b.matched) - Number(a.matched) ||
          b.owedCents - a.owedCents ||
          a.name.localeCompare(b.name, 'fr'),
      )
    const selected = contactId ?? options[0]?.id ?? null
    const items = selected
      ? await toReceivables(
          this.linked,
          this.db,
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
      available,
      items.map((item) => ({
        id: item.id,
        date: item.bookingDate,
        leftCents: item.leftCents,
      })),
    )
    return {
      transactionId,
      splitId: line.splitId,
      direction,
      amountCents: Math.abs(line.amountCents),
      linkedCents,
      availableCents: available,
      contacts: options,
      contactId: selected,
      items,
      suggestion: suggestion.links,
      exact: suggestion.exact,
    }
  }

  /**
   * Repayments to confirm in the review queue (« Remboursement de Camille
   * ? »): transfers of the last `SUGGESTION_DAYS` days not linked yet, whose
   * label matches a contact's bank words and whose amount is exactly some of
   * that contact's open items in its direction.
   */
  async repaymentSuggestions(
    now: Date = new Date(),
  ): Promise<RepaymentSuggestionDto[]> {
    const contacts = (
      await this.db
        .select()
        .from(contactsTable)
        .where(isNull(contactsTable.archivedAt))
    ).filter((c) => c.matchLabels.length > 0)
    if (contacts.length === 0) return []
    const open = (await receivableRows(this.db)).filter(
      (row) => leftCents(row) > 0,
    )
    if (open.length === 0) return []
    const today = parisToday(now)
    const t = transactionsTable
    const candidates = await this.db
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
      })
    }
    return result
  }

  // --- Integrity checks (#427) ----------------------------------------------

  /**
   * Every receivable's figures for the integrity checks (#427), as stored:
   * share, repaid and let go, with the expense's account (null for « Quelqu'un
   * a payé pour moi ») and day. `leftCents` is share − repaid − let go,
   * never clamped, so a receivable repaid past its share shows below zero.
   */
  async settlementFigures(executor: Executor = this.db): Promise<
    {
      id: string
      direction: ReceivableDirection
      transactionId: string
      accountId: string | null
      bookingDate: string
      amountCents: number
      repaidCents: number
      forgivenCents: number
      leftCents: number
    }[]
  > {
    const paid = paidSubquery(executor)
    const r = receivablesTable
    const t = transactionsTable
    const rows = await executor
      .select({
        id: r.id,
        direction: r.direction,
        transactionId: r.transactionId,
        accountId: t.accountId,
        bookingDate: t.bookingDate,
        amountCents: r.amountCents,
        forgivenCents: r.forgivenCents,
        repaidCents: sql<number>`coalesce(${paid.paidCents}, 0)`.mapWith(
          Number,
        ),
      })
      .from(r)
      .innerJoin(t, eq(t.id, r.transactionId))
      .leftJoin(paid, eq(paid.receivableId, r.id))
    // Unclamped: below 0 is what the integrity check reports (#427).
    return rows.map((row) => ({
      ...row,
      leftCents: row.amountCents - row.repaidCents - row.forgivenCents,
    }))
  }

  /**
   * Repayment transfers whose linked repayments add up to more than the
   * transfer (or its split part) (#427): each with what was linked and the
   * line's own amount.
   */
  async repaymentsOverTransfer(executor: Executor = this.db): Promise<
    {
      transactionId: string
      accountId: string | null
      bookingDate: string
      lineCents: number
      linkedCents: number
    }[]
  > {
    const p = receivablePaymentsTable
    const t = transactionsTable
    const s = transactionSplitsTable
    const lineCents = sql<number>`abs(coalesce(${s.amountCents}, ${t.amountCents}))`
    const linkedCents = sql<number>`sum(${p.amountCents})::bigint`
    return executor
      .select({
        transactionId: t.id,
        accountId: t.accountId,
        bookingDate: t.bookingDate,
        lineCents: lineCents.mapWith(Number),
        linkedCents: linkedCents.mapWith(Number),
      })
      .from(p)
      .innerJoin(t, eq(t.id, p.transactionId))
      .leftJoin(s, eq(s.id, p.splitId))
      .groupBy(t.id, s.id)
      .having(sql`${linkedCents} > ${lineCents}`)
  }
}
