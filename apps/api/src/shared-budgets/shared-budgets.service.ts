import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  lte,
  or,
  sql,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { resolvePeriod } from '#/coverage/coverage'
import { DatabaseService } from '#/database/database.service'
import { sealShared } from '#/common/encryption/shared-text'
import { encryptedColumnName } from '#/database/schema/encrypted'
import { lineLabelColumns, withShownLabel } from '#/transactions/shown-label'
import * as schema from '#/database/schema'
import {
  categoriesTable,
  contactLinksTable,
  contactsTable,
  sharedBudgetCategoriesTable,
  sharedBudgetLinesTable,
  sharedBudgetMonthsTable,
  sharedBudgetSpendingTable,
  sharedBudgetTargetsTable,
  sharedBudgetsTable,
  transactionLinesView,
  usersTable,
} from '#/database/schema'
import type { CategoryIcon } from '#/categories/category-icons'
import {
  comparedThrough,
  lineFigures,
  type MemberMonth,
  type SpendingRow,
} from './shared-budget-math'
import type {
  CreateSharedLineDto,
  EndSharedLineDto,
  MapSharedLineDto,
  SharedBudgetMonthDto,
  SharedBudgetsDto,
  SharedBudgetState,
  SharedBudgetSummaryDto,
  SharedLineDetailDto,
  SharedOperationDto,
  UpdateSharedLineDto,
} from './shared-budgets.dto'
import {
  SHARED_LABEL_MAX,
  type SelectSharedBudget,
} from './shared-budgets.schema'
import { monthEnd, monthStart, parisMonth, shiftMonth } from '#/common/calendar'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/** The columns under the budget's key (#750). */
const LINE_NAME = encryptedColumnName('shared_budget_lines', 'name')
const SPENDING_LABEL = encryptedColumnName('shared_budget_spending', 'label')

/** A budget row seen from the signed-in user's side. */
interface Side {
  budget: SelectSharedBudget
  me: string
  partner: string | null
  state: SharedBudgetState
  /** The user's own contact for the other, or null. */
  contactId: string | null
}

/**
 * A budget two linked users share (#562, ADR 0009 § 5). Both read its lines
 * and targets and each member's spending per line; neither reads the other's
 * rows. Each member writes their own month (`shared_budget_months`,
 * `shared_budget_spending`) from their own session, from their part in
 * `transaction_lines` (shares owed to them removed, so a shared expense
 * counts once) in the categories they mapped to each line: one row per day,
 * or per operation with its label for a category whose detail they share.
 * The other's figures are as of their last visit (`syncedAt`). Transfers
 * never count. Labels and amounts are never logged.
 */
@Injectable()
export class SharedBudgetsService {
  constructor(private readonly database: DatabaseService) {}

  private get db(): Db {
    return this.database.db
  }

  // --- Budgets --------------------------------------------------------------

  /** The user's shared budgets and the linked contacts without one. */
  async list(): Promise<SharedBudgetsDto> {
    return this.db.transaction(async (tx) => {
      const me = await currentUser(tx)
      const rows = await tx
        .select()
        .from(sharedBudgetsTable)
        .orderBy(asc(sharedBudgetsTable.createdAt))
      const budgets: SharedBudgetSummaryDto[] = []
      for (const budget of rows) {
        const side = sideOf(budget, me)
        budgets.push({
          id: budget.id,
          partnerName: await partnerName(tx, side),
          state: side.state,
        })
      }
      const withBudget = new Set(
        rows
          .filter((b) => b.firstUserId !== null && b.secondUserId !== null)
          .map((b) => (b.firstUserId === me ? b.secondUserId : b.firstUserId)),
      )
      const links = await tx
        .select({
          fromUserId: contactLinksTable.fromUserId,
          fromContactId: contactLinksTable.fromContactId,
          toUserId: contactLinksTable.toUserId,
          toContactId: contactLinksTable.toContactId,
        })
        .from(contactLinksTable)
        .where(isNotNull(contactLinksTable.acceptedAt))
      const candidates: SharedBudgetsDto['candidates'] = []
      for (const link of links) {
        const mine = link.fromUserId === me
        const other = mine ? link.toUserId : link.fromUserId
        const contactId = mine ? link.fromContactId : link.toContactId
        if (!other || !contactId || withBudget.has(other)) continue
        const [contact] = await tx
          .select({ name: contactsTable.name })
          .from(contactsTable)
          .where(eq(contactsTable.id, contactId))
        if (contact) candidates.push({ contactId, name: contact.name })
      }
      return { budgets, candidates }
    })
  }

  /** Starts a shared budget with a linked contact; they join it later. */
  async create(contactId: string): Promise<SharedBudgetSummaryDto> {
    return this.db.transaction(async (tx) => {
      const me = await currentUser(tx)
      const [contact] = await tx
        .select({ id: contactsTable.id, name: contactsTable.name })
        .from(contactsTable)
        .where(eq(contactsTable.id, contactId))
      if (!contact) throw new NotFoundException('Contact not found')
      const [link] = await tx
        .select({
          fromUserId: contactLinksTable.fromUserId,
          toUserId: contactLinksTable.toUserId,
        })
        .from(contactLinksTable)
        .where(
          and(
            isNotNull(contactLinksTable.acceptedAt),
            or(
              eq(contactLinksTable.fromContactId, contactId),
              eq(contactLinksTable.toContactId, contactId),
            ),
          ),
        )
      if (!link) {
        throw new BadRequestException(
          'A shared budget is made with a contact linked to their Capi account',
        )
      }
      const other = link.fromUserId === me ? link.toUserId! : link.fromUserId
      const [existing] = await tx
        .select({ id: sharedBudgetsTable.id })
        .from(sharedBudgetsTable)
        .where(
          or(
            and(
              eq(sharedBudgetsTable.firstUserId, me),
              eq(sharedBudgetsTable.secondUserId, other),
            ),
            and(
              eq(sharedBudgetsTable.firstUserId, other),
              eq(sharedBudgetsTable.secondUserId, me),
            ),
          ),
        )
      if (existing) {
        throw new ConflictException('You already share a budget with them')
      }
      const [created] = await tx
        .insert(sharedBudgetsTable)
        .values({ firstContactId: contactId, secondUserId: other })
        .returning({ id: sharedBudgetsTable.id })
      return { id: created.id, partnerName: contact.name, state: 'waiting' }
    })
  }

  /** Joins a budget the other created, naming the user's own contact. */
  async join(budgetId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const side = await this.side(tx, budgetId)
      if (side.state !== 'invited') {
        throw new ConflictException('Nothing to join')
      }
      const contactId = await linkedContact(tx, side.me, side.partner!)
      await tx
        .update(sharedBudgetsTable)
        .set({ joinedAt: new Date(), secondContactId: contactId })
        .where(eq(sharedBudgetsTable.id, budgetId))
    })
  }

  /**
   * Leaves a budget (or declines it, or cancels the invitation): the user's
   * mappings go, the budget and its history stay with the other, and go
   * with the last one out.
   */
  async leave(budgetId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const side = await this.side(tx, budgetId)
      const alone =
        side.state === 'alone' ||
        side.state === 'waiting' ||
        side.state === 'invited'
      if (alone) {
        // Nobody else has a history in it: it goes.
        await tx
          .delete(sharedBudgetsTable)
          .where(eq(sharedBudgetsTable.id, budgetId))
        return
      }
      // The row no longer names the user once written: they see it for
      // this statement only (the policy's `app.leaving_shared_budget`).
      await tx.execute(
        sql`select set_config('app.leaving_shared_budget', ${budgetId}, true)`,
      )
      await tx
        .update(sharedBudgetsTable)
        .set(
          side.budget.firstUserId === side.me
            ? { firstUserId: null }
            : { secondUserId: null },
        )
        .where(eq(sharedBudgetsTable.id, budgetId))
      await tx.execute(
        sql`select set_config('app.leaving_shared_budget', '', true)`,
      )
    })
  }

  // --- Lines ----------------------------------------------------------------

  async createLine(dto: CreateSharedLineDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.side(tx, dto.budgetId, { write: true })
      const [{ position }] = await tx
        .select({
          position: sql<number>`coalesce(max(${sharedBudgetLinesTable.position}) + 1, 0)::int`,
        })
        .from(sharedBudgetLinesTable)
        .where(eq(sharedBudgetLinesTable.budgetId, dto.budgetId))
      const [line] = await tx
        .insert(sharedBudgetLinesTable)
        .values({
          budgetId: dto.budgetId,
          name: sealShared(dto.budgetId, LINE_NAME, dto.name),
          icon: dto.icon ?? null,
          color: dto.color ?? null,
          position,
        })
        .returning({ id: sharedBudgetLinesTable.id })
      await tx.insert(sharedBudgetTargetsTable).values({
        budgetId: dto.budgetId,
        lineId: line.id,
        effectiveFrom: monthStart(dto.month),
        monthlyTargetCents: dto.targetCents,
      })
    })
  }

  async updateLine(dto: UpdateSharedLineDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      const line = await this.line(tx, dto.lineId)
      await this.side(tx, line.budgetId, { write: true })
      const changes = {
        ...(dto.name !== undefined && {
          name: sealShared(line.budgetId, LINE_NAME, dto.name),
        }),
        ...(dto.icon !== undefined && { icon: dto.icon }),
        ...(dto.color !== undefined && { color: dto.color }),
      }
      if (Object.keys(changes).length > 0) {
        await tx
          .update(sharedBudgetLinesTable)
          .set(changes)
          .where(eq(sharedBudgetLinesTable.id, dto.lineId))
      }
      if (dto.targetCents !== undefined) {
        await setTarget(tx, line, dto.month, dto.targetCents)
      }
    })
  }

  /** Ends a line from a month on: earlier months keep it. */
  async endLine(dto: EndSharedLineDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      const line = await this.line(tx, dto.lineId)
      await this.side(tx, line.budgetId, { write: true })
      await setTarget(tx, line, dto.month, null)
    })
  }

  /**
   * Which of the user's own categories fill a line, and whether the other
   * reads their operations. A category moves here from another line of the
   * same budget.
   */
  async mapLine(dto: MapSharedLineDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      const line = await this.line(tx, dto.lineId)
      const side = await this.side(tx, line.budgetId, { write: true })
      const ids = [...new Set(dto.categoryIds)]
      if (ids.length > 0) {
        const found = await tx
          .select({ id: categoriesTable.id, kind: categoriesTable.kind })
          .from(categoriesTable)
          .where(inArray(categoriesTable.id, ids))
        if (
          found.length !== ids.length ||
          found.some((c) => c.kind !== 'expense')
        ) {
          throw new BadRequestException(
            'categoryIds must be your own expense categories',
          )
        }
      }
      await tx
        .delete(sharedBudgetCategoriesTable)
        .where(
          and(
            eq(sharedBudgetCategoriesTable.budgetId, line.budgetId),
            or(
              eq(sharedBudgetCategoriesTable.lineId, line.id),
              ids.length > 0
                ? inArray(sharedBudgetCategoriesTable.categoryId, ids)
                : undefined,
            ),
          ),
        )
      if (ids.length > 0) {
        await tx.insert(sharedBudgetCategoriesTable).values(
          ids.map((categoryId) => ({
            budgetId: line.budgetId,
            lineId: line.id,
            categoryId,
            shareDetail: dto.shareDetail,
          })),
        )
      }
      // Every month the user already wrote follows the new mapping.
      const written = await tx
        .select({ month: sharedBudgetMonthsTable.month })
        .from(sharedBudgetMonthsTable)
        .where(
          and(
            eq(sharedBudgetMonthsTable.budgetId, line.budgetId),
            eq(sharedBudgetMonthsTable.memberUserId, side.me),
          ),
        )
      const months = new Set([
        parisMonth(),
        ...written.map((w) => w.month.slice(0, 7)),
      ])
      for (const month of months) await this.sync(tx, side, month)
    })
  }

  // --- Months ---------------------------------------------------------------

  /**
   * A month of a shared budget: the user's own figures written first, then
   * both members' read back, compared like for like when a month is partial.
   */
  async month(
    budgetId: string,
    requested: string | undefined,
  ): Promise<SharedBudgetMonthDto> {
    return this.db.transaction(async (tx) => {
      const side = await this.side(tx, budgetId)
      const month = requested ?? parisMonth()
      await this.sync(tx, side, month)
      return this.read(tx, side, month)
    })
  }

  /** A line's operations: the user's own, the other's when shared. */
  async lineDetail(
    lineId: string,
    month: string,
  ): Promise<SharedLineDetailDto> {
    return this.db.transaction(async (tx) => {
      const line = await this.line(tx, lineId)
      const side = await this.side(tx, line.budgetId)
      const mapped = await tx
        .select({ categoryId: sharedBudgetCategoriesTable.categoryId })
        .from(sharedBudgetCategoriesTable)
        .where(
          and(
            eq(sharedBudgetCategoriesTable.lineId, lineId),
            eq(sharedBudgetCategoriesTable.userId, side.me),
          ),
        )
      const mine = await ownOperations(
        tx,
        mapped.map((m) => m.categoryId),
        month,
      )
      let partner: SharedOperationDto[] | null = null
      if (side.partner) {
        const rows = await tx
          .select({
            bookedOn: sharedBudgetSpendingTable.bookedOn,
            label: sharedBudgetSpendingTable.label,
            amountCents: sharedBudgetSpendingTable.amountCents,
          })
          .from(sharedBudgetSpendingTable)
          .innerJoin(
            sharedBudgetMonthsTable,
            eq(sharedBudgetMonthsTable.id, sharedBudgetSpendingTable.monthId),
          )
          .where(
            and(
              eq(sharedBudgetSpendingTable.lineId, lineId),
              eq(sharedBudgetMonthsTable.memberUserId, side.partner),
              eq(sharedBudgetMonthsTable.month, monthStart(month)),
            ),
          )
          .orderBy(desc(sharedBudgetSpendingTable.bookedOn))
        // Only operations they chose to share carry a label.
        const shared = rows.filter(
          (r): r is typeof r & { label: string } => r.label !== null,
        )
        partner = shared.length > 0 ? shared : null
      }
      return { mine, partner }
    })
  }

  /**
   * Writes the user's own month of every shared budget they are in (after
   * an import, so the other sees it without waiting for a visit).
   */
  async syncAll(executor: Executor, months: readonly string[]): Promise<void> {
    const me = await currentUser(executor)
    const budgets = await executor
      .select()
      .from(sharedBudgetsTable)
      .where(
        or(
          eq(sharedBudgetsTable.firstUserId, me),
          eq(sharedBudgetsTable.secondUserId, me),
        ),
      )
    for (const budget of budgets) {
      const side = sideOf(budget, me)
      if (side.state === 'invited') continue
      for (const month of months) await this.sync(executor, side, month)
    }
  }

  // --- Internals ------------------------------------------------------------

  /** The budget as the user sees it; 404 when they are not in it. */
  private async side(
    executor: Executor,
    budgetId: string,
    { write = false }: { write?: boolean } = {},
  ): Promise<Side> {
    const me = await currentUser(executor)
    const [budget] = await executor
      .select()
      .from(sharedBudgetsTable)
      .where(
        and(
          eq(sharedBudgetsTable.id, budgetId),
          or(
            eq(sharedBudgetsTable.firstUserId, me),
            eq(sharedBudgetsTable.secondUserId, me),
          ),
        ),
      )
    if (!budget) throw new NotFoundException('Shared budget not found')
    const side = sideOf(budget, me)
    if (write && side.state === 'invited') {
      throw new ConflictException('Join the budget first')
    }
    return side
  }

  private async line(executor: Executor, lineId: string) {
    const [line] = await executor
      .select({
        id: sharedBudgetLinesTable.id,
        budgetId: sharedBudgetLinesTable.budgetId,
      })
      .from(sharedBudgetLinesTable)
      .where(eq(sharedBudgetLinesTable.id, lineId))
    if (!line) throw new NotFoundException('Shared line not found')
    return line
  }

  /**
   * Writes the user's month: its coverage, and their part per line from the
   * categories they mapped (per day, or per operation where shared).
   */
  private async sync(executor: Executor, side: Side, month: string) {
    if (side.state === 'invited') return
    if (month > parisMonth()) return
    const mapped = await executor
      .select({
        categoryId: sharedBudgetCategoriesTable.categoryId,
        lineId: sharedBudgetCategoriesTable.lineId,
        shareDetail: sharedBudgetCategoriesTable.shareDetail,
      })
      .from(sharedBudgetCategoriesTable)
      .where(
        and(
          eq(sharedBudgetCategoriesTable.budgetId, side.budget.id),
          // Row-level security keeps it to the user's; said again here.
          eq(sharedBudgetCategoriesTable.userId, side.me),
        ),
      )
    const period = await resolvePeriod(executor, month)
    const t = transactionLinesView
    const operations =
      mapped.length === 0
        ? []
        : await executor
            .select({
              categoryId: t.categoryId,
              bookedOn: t.bookingDate,
              amountCents: t.amountCents,
              ...lineLabelColumns,
            })
            .from(t)
            .where(
              and(
                eq(t.kind, 'expense'),
                inArray(
                  t.categoryId,
                  mapped.map((m) => m.categoryId),
                ),
                gte(t.bookingDate, monthStart(month)),
                lt(t.bookingDate, monthStart(shiftMonth(month, 1))),
              ),
            )
    const byCategory = new Map(mapped.map((m) => [m.categoryId, m]))
    const perDay = new Map<
      string,
      { lineId: string; bookedOn: string; amountCents: number }
    >()
    const detail: {
      lineId: string
      bookedOn: string
      amountCents: number
      label: string
    }[] = []
    for (const op of operations.map(withShownLabel)) {
      const mapping = byCategory.get(op.categoryId!)!
      // The owner's part is negative when spent: positive here.
      const amountCents = -op.amountCents
      if (amountCents === 0) continue
      if (mapping.shareDetail) {
        detail.push({
          lineId: mapping.lineId,
          bookedOn: op.bookedOn,
          amountCents,
          label: op.label.slice(0, SHARED_LABEL_MAX),
        })
        continue
      }
      const key = `${mapping.lineId}|${op.bookedOn}`
      const day = perDay.get(key)
      if (day) day.amountCents += amountCents
      else
        perDay.set(key, {
          lineId: mapping.lineId,
          bookedOn: op.bookedOn,
          amountCents,
        })
    }
    await executor
      .delete(sharedBudgetMonthsTable)
      .where(
        and(
          eq(sharedBudgetMonthsTable.budgetId, side.budget.id),
          eq(sharedBudgetMonthsTable.memberUserId, side.me),
          eq(sharedBudgetMonthsTable.month, monthStart(month)),
        ),
      )
    const [row] = await executor
      .insert(sharedBudgetMonthsTable)
      .values({
        budgetId: side.budget.id,
        month: monthStart(month),
        status: period.status,
        dataUntil: period.status === 'partial' ? period.dataUntil : null,
      })
      .returning({ id: sharedBudgetMonthsTable.id })
    const spending = [
      ...[...perDay.values()]
        .filter((d) => d.amountCents !== 0)
        .map((d) => ({ ...d, label: null })),
      ...detail,
    ]
    if (spending.length > 0) {
      await executor.insert(sharedBudgetSpendingTable).values(
        spending.map((s) => ({
          budgetId: side.budget.id,
          monthId: row.id,
          ...s,
          label:
            s.label === null
              ? null
              : sealShared(side.budget.id, SPENDING_LABEL, s.label),
        })),
      )
    }
  }

  private async read(
    executor: Executor,
    side: Side,
    month: string,
  ): Promise<SharedBudgetMonthDto> {
    const budgetId = side.budget.id
    const start = monthStart(month)
    const [lines, targets, months, spending, mapped] = await Promise.all([
      executor
        .select()
        .from(sharedBudgetLinesTable)
        .where(eq(sharedBudgetLinesTable.budgetId, budgetId))
        .orderBy(asc(sharedBudgetLinesTable.position)),
      executor
        .select({
          lineId: sharedBudgetTargetsTable.lineId,
          effectiveFrom: sharedBudgetTargetsTable.effectiveFrom,
          targetCents: sharedBudgetTargetsTable.monthlyTargetCents,
        })
        .from(sharedBudgetTargetsTable)
        .where(
          and(
            eq(sharedBudgetTargetsTable.budgetId, budgetId),
            lte(sharedBudgetTargetsTable.effectiveFrom, start),
          ),
        )
        .orderBy(desc(sharedBudgetTargetsTable.effectiveFrom)),
      executor
        .select()
        .from(sharedBudgetMonthsTable)
        .where(
          and(
            eq(sharedBudgetMonthsTable.budgetId, budgetId),
            eq(sharedBudgetMonthsTable.month, start),
          ),
        ),
      executor
        .select({
          memberUserId: sharedBudgetMonthsTable.memberUserId,
          lineId: sharedBudgetSpendingTable.lineId,
          bookedOn: sharedBudgetSpendingTable.bookedOn,
          amountCents: sharedBudgetSpendingTable.amountCents,
          labelled: sql<boolean>`${sharedBudgetSpendingTable.label} is not null`,
        })
        .from(sharedBudgetSpendingTable)
        .innerJoin(
          sharedBudgetMonthsTable,
          eq(sharedBudgetMonthsTable.id, sharedBudgetSpendingTable.monthId),
        )
        .where(
          and(
            eq(sharedBudgetSpendingTable.budgetId, budgetId),
            eq(sharedBudgetMonthsTable.month, start),
          ),
        ),
      executor
        .select()
        .from(sharedBudgetCategoriesTable)
        .where(
          and(
            eq(sharedBudgetCategoriesTable.budgetId, budgetId),
            eq(sharedBudgetCategoriesTable.userId, side.me),
          ),
        ),
    ])
    // The latest target on or before the month; a null one ends the line.
    const targetOf = new Map<
      string,
      { targetCents: number | null; effectiveFrom: string }
    >()
    for (const row of targets) {
      if (!targetOf.has(row.lineId)) targetOf.set(row.lineId, row)
    }
    const active = lines.filter((l) => targetOf.get(l.id)?.targetCents != null)
    // The other member: whoever wrote a month that is not the user's.
    const partnerId =
      side.partner ??
      months.find((m) => m.memberUserId !== side.me)?.memberUserId ??
      null
    const memberOf = (userId: string) => (userId === side.me ? 'me' : 'partner')
    const rows: SpendingRow[] = spending
      .filter((s) => s.memberUserId === side.me || s.memberUserId === partnerId)
      .map((s) => ({
        member: memberOf(s.memberUserId),
        lineId: s.lineId,
        bookedOn: s.bookedOn,
        amountCents: s.amountCents,
      }))
    const monthOf = (userId: string | null) =>
      userId === null
        ? undefined
        : months.find((m) => m.memberUserId === userId)
    const mineMonth = monthOf(side.me)
    const partnerMonth = monthOf(partnerId)
    const asMember = (m: typeof mineMonth): MemberMonth | null =>
      m
        ? { status: m.status as MemberMonth['status'], dataUntil: m.dataUntil }
        : null
    const through = comparedThrough([
      asMember(mineMonth),
      asMember(partnerMonth),
    ])
    const days = Number(monthEnd(month).slice(8, 10))
    const figures = lineFigures(
      active.map((l) => ({
        lineId: l.id,
        targetCents: targetOf.get(l.id)!.targetCents!,
      })),
      rows,
      through,
      days,
    )
    const partnerLabelled = new Set(
      spending
        .filter((s) => s.memberUserId === partnerId && s.labelled)
        .map((s) => s.lineId),
    )
    const name = await partnerName(executor, side)
    const spent = (member: 'me' | 'partner') =>
      rows
        .filter((r) => r.member === member)
        .reduce((t, r) => t + r.amountCents, 0)
    const totals = figures.reduce(
      (acc, f) => ({
        targetCents: acc.targetCents + f.targetCents,
        spentCents: acc.spentCents + f.spentCents,
      }),
      { targetCents: 0, spentCents: 0 },
    )
    return {
      id: budgetId,
      month,
      partnerName: name,
      state: side.state,
      members: [
        {
          member: 'me',
          name: 'Vous',
          status: (mineMonth?.status as MemberMonth['status']) ?? null,
          dataUntil: mineMonth?.dataUntil ?? null,
          syncedAt: mineMonth?.syncedAt ?? null,
          spentCents: spent('me'),
        },
        {
          member: 'partner',
          name,
          status: (partnerMonth?.status as MemberMonth['status']) ?? null,
          dataUntil: partnerMonth?.dataUntil ?? null,
          syncedAt: partnerMonth?.syncedAt ?? null,
          spentCents: spent('partner'),
        },
      ],
      comparedThrough: through,
      lines: active.map((line, index) => {
        const f = figures[index]
        const mine = mapped.filter((m) => m.lineId === line.id)
        return {
          id: line.id,
          name: line.name,
          icon: line.icon as CategoryIcon | null,
          color: line.color,
          targetCents: f.targetCents,
          effectiveFrom: targetOf.get(line.id)!.effectiveFrom.slice(0, 7),
          meCents: f.meCents,
          partnerCents: f.partnerCents,
          spentCents: f.spentCents,
          remainingCents: f.targetCents - f.spentCents,
          comparedCents: f.comparedCents,
          paceCents: f.paceCents,
          status: f.status,
          categoryIds: mine.map((m) => m.categoryId),
          shareDetail: mine.some((m) => m.shareDetail),
          partnerShares: partnerLabelled.has(line.id),
        }
      }),
      totals: {
        ...totals,
        remainingCents: totals.targetCents - totals.spentCents,
        overCount: figures.filter((f) => f.status === 'over').length,
        warningCount: figures.filter((f) => f.status === 'warning').length,
      },
    }
  }
}

function sideOf(budget: SelectSharedBudget, me: string): Side {
  const first = budget.firstUserId === me
  const partner = first ? budget.secondUserId : budget.firstUserId
  const state: SharedBudgetState =
    budget.joinedAt === null
      ? first
        ? 'waiting'
        : 'invited'
      : partner === null
        ? 'alone'
        : 'joined'
  return {
    budget,
    me,
    partner,
    state,
    contactId: first ? budget.firstContactId : budget.secondContactId,
  }
}

/** The other member by the user's own contact, else their account name. */
async function partnerName(executor: Executor, side: Side): Promise<string> {
  // Before joining, the contact linked to them (#561).
  const contactId =
    side.contactId ??
    (side.partner ? await linkedContact(executor, side.me, side.partner) : null)
  if (contactId) {
    const [contact] = await executor
      .select({ name: contactsTable.name })
      .from(contactsTable)
      .where(eq(contactsTable.id, contactId))
    if (contact) return contact.name
  }
  if (side.partner) {
    const [user] = await executor
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, side.partner))
    if (user?.name) return user.name
  }
  return 'Ancien membre'
}

/** The user's own contact linked to `other` (#561), or null. */
async function linkedContact(
  executor: Executor,
  me: string,
  other: string,
): Promise<string | null> {
  const [link] = await executor
    .select({
      fromUserId: contactLinksTable.fromUserId,
      fromContactId: contactLinksTable.fromContactId,
      toContactId: contactLinksTable.toContactId,
    })
    .from(contactLinksTable)
    .where(
      and(
        isNotNull(contactLinksTable.acceptedAt),
        or(
          and(
            eq(contactLinksTable.fromUserId, me),
            eq(contactLinksTable.toUserId, other),
          ),
          and(
            eq(contactLinksTable.fromUserId, other),
            eq(contactLinksTable.toUserId, me),
          ),
        ),
      ),
    )
  if (!link) return null
  return link.fromUserId === me ? link.fromContactId : link.toContactId
}

/** Sets (or ends, with null) a line's target from a month on. */
async function setTarget(
  executor: Executor,
  line: { id: string; budgetId: string },
  month: string,
  targetCents: number | null,
) {
  await executor
    .insert(sharedBudgetTargetsTable)
    .values({
      budgetId: line.budgetId,
      lineId: line.id,
      effectiveFrom: monthStart(month),
      monthlyTargetCents: targetCents,
    })
    .onConflictDoUpdate({
      target: [
        sharedBudgetTargetsTable.lineId,
        sharedBudgetTargetsTable.effectiveFrom,
      ],
      set: { monthlyTargetCents: targetCents },
    })
}

/** The user's own operations of a month in some of their categories. */
async function ownOperations(
  executor: Executor,
  categoryIds: string[],
  month: string,
): Promise<SharedOperationDto[]> {
  if (categoryIds.length === 0) return []
  const t = transactionLinesView
  const rows = await executor
    .select({
      bookedOn: t.bookingDate,
      ...lineLabelColumns,
      amountCents: t.amountCents,
    })
    .from(t)
    .where(
      and(
        eq(t.kind, 'expense'),
        inArray(t.categoryId, categoryIds),
        gte(t.bookingDate, monthStart(month)),
        lt(t.bookingDate, monthStart(shiftMonth(month, 1))),
      ),
    )
    .orderBy(desc(t.bookingDate))
  return rows
    .map(withShownLabel)
    .filter((r) => r.amountCents !== 0)
    .map((r) => ({ ...r, amountCents: -r.amountCents }))
}

async function currentUser(executor: Executor): Promise<string> {
  const [row] = await executor.execute<{ id: string | null }>(
    sql`select app_user_id() as id`,
  )
  if (!row?.id) throw new Error('No user in this transaction')
  return row.id
}
