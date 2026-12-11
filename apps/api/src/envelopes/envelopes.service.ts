import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { AccountsService } from '#/accounts/accounts.service'
import { DatabaseService } from '#/database/database.service'
import {
<<<<<<< HEAD
  accountsTable,
  categoriesTable,
=======
>>>>>>> 39ffadee (refactor(envelopes): split envelopes.service into offers, dtos, attach and store files (#973))
  envelopeCategoriesTable,
  type SelectEnvelope,
} from '#/database/schema'
import { monthsLeft } from '#/savings/savings-math'
import { monthBounds } from '#/transactions/transactions.service'
import { TRANSFER_MATCH_TOLERANCE_DAYS } from '#/transactions/transfer-links/match-transfers'
import {
  type AccountEnvelopesDto,
  type ApplySplitDto,
  type AttachTransactionDto,
  BASIS_POINTS_FULL,
  type CreateEnvelopeDto,
  type EnvelopeDetailDto,
  type EnvelopeSummaryDto,
  ENVELOPE_HISTORY_MONTHS,
  ENVELOPE_MOVEMENTS_LIMIT,
  type EnvelopeMonthDto,
  type EnvelopeOffersDto,
  type EnvelopePlanDto,
  type MoveEnvelopeMoneyDto,
  type TopUpEnvelopeDto,
  type SetEstimateDto,
  type SetSplitKeyDto,
  type UpdateEnvelopeDto,
} from './dto/envelope.dto'
import { attachIn } from './attach'
import { historyOf, paidItems, toDtos } from './envelope-dtos'
import {
  allocatedOn,
  assertCategories,
  type Db,
  dismissIn,
  e,
  type Executor,
  findEnvelope,
  findTransaction,
  holdings,
  key,
  lockAccount,
  m,
  setCategories,
  splitKeyOf,
  writeEstimate,
} from './envelope-store'
import { envelopeOffers } from './offers'
import { splitSavingIn, writeSplitKey } from './split-writes'
import { envelopePaid } from './paid'
import {
  estimateFor,
  linePayments,
  storedLines,
  writeEstimate,
} from './estimate'
import { monthsUntil, parisMonth, parisToday } from '#/common/calendar'

<<<<<<< HEAD
type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/** Most offers of each kind returned at once, newest first. */
const OFFERS_LIMIT = 100

const m = envelopeMovementsTable
const e = envelopesTable

/** `${envelopeId}|${accountId}` → cents held there. */
type Holdings = Map<string, number>
const key = (envelopeId: string, accountId: string) =>
  `${envelopeId}|${accountId}`

=======
>>>>>>> 39ffadee (refactor(envelopes): split envelopes.service into offers, dtos, attach and store files (#973))
/**
 * Envelopes (#429, ADR 0008): money set aside for a goal, split across
 * accounts. A label on money: nothing here writes a transaction, a balance or
 * a snapshot, so net worth and every statistic are untouched. An envelope's
 * amount on an account is the sum of its ledger rows (`envelope_movements`);
 * « libre » is the account's balance minus its envelopes.
 */
@Injectable()
export class EnvelopesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly accounts: AccountsService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  /* ==========================================================================
   * READ
   * ======================================================================= */

  /** Active envelopes by due date (none last), then archived ones if asked. */
  async list(
    { includeArchived = false }: { includeArchived?: boolean } = {},
    {
      now = new Date(),
      executor = this.db,
    }: { now?: Date; executor?: Executor } = {},
  ): Promise<EnvelopeSummaryDto[]> {
    const envelopes = await executor
      .select()
      .from(e)
      .where(includeArchived ? undefined : isNull(e.archivedAt))
      .orderBy(
        sql`${e.archivedAt} is not null`,
        sql`${e.dueDate} asc nulls last`,
        asc(e.createdAt),
        asc(e.id),
      )
    return this.toDtos(envelopes, now, executor)
  }

  async detail(
    id: string,
    {
      now = new Date(),
      executor = this.db,
    }: { now?: Date; executor?: Executor } = {},
  ): Promise<EnvelopeDetailDto> {
    const envelope = await findEnvelope(id, executor)
    const [dto] = await this.toDtos([envelope], now, executor)

    const months = monthsUntil(parisMonth(now), ENVELOPE_HISTORY_MONTHS)
    const [byMonth, movements] = await Promise.all([
      executor
        .select({
          month: sql<string>`to_char(${m.onDate}, 'YYYY-MM')`,
          accountId: m.accountId,
          amountCents: sql<number>`sum(${m.amountCents})::bigint`.mapWith(
            Number,
          ),
        })
        .from(m)
        .where(eq(m.envelopeId, id))
        .groupBy(sql`1`, m.accountId),
      executor
        .select({
          id: m.id,
          accountId: m.accountId,
          amountCents: m.amountCents,
          onDate: m.onDate,
          reason: m.reason,
          counterEnvelopeId: m.counterEnvelopeId,
          transactionId: m.transactionId,
          note: m.note,
        })
        .from(m)
        .where(eq(m.envelopeId, id))
        .orderBy(desc(m.onDate), desc(m.createdAt), desc(m.id))
        .limit(ENVELOPE_MOVEMENTS_LIMIT),
    ])

    const history = historyOf(months, byMonth)
    return { ...dto, history, movements }
  }

  /** An account's split between its envelopes and « libre », and its key. */
  async forAccount(
    accountId: string,
    executor: Executor = this.db,
  ): Promise<AccountEnvelopesDto> {
    const account = await this.accounts.findOne(accountId, executor)
    const [rows, splitKey] = await Promise.all([
      executor
        .select({
          envelopeId: e.id,
          name: e.name,
          icon: e.icon,
          color: e.color,
          archivedAt: e.archivedAt,
          amountCents: sql<number>`sum(${m.amountCents})::bigint`.mapWith(
            Number,
          ),
        })
        .from(m)
        .innerJoin(e, eq(e.id, m.envelopeId))
        .where(eq(m.accountId, accountId))
        .groupBy(e.id),
      splitKeyOf(accountId, executor),
    ])
    const balance = account.balanceCents
    const envelopes = rows
      .filter((row) => row.amountCents !== 0)
      .sort((a, b) => b.amountCents - a.amountCents)
      .map((row) => ({
        envelopeId: row.envelopeId,
        name: row.name,
        icon: row.icon,
        color: row.color,
        archived: row.archivedAt !== null,
        amountCents: row.amountCents,
        shareOfBalance:
          balance !== null && balance > 0
            ? Math.round((row.amountCents * BASIS_POINTS_FULL) / balance)
            : null,
      }))
    const allocatedCents = envelopes.reduce((s, row) => s + row.amountCents, 0)
    const freeCents = balance === null ? null : balance - allocatedCents
    return {
      accountId,
      balanceCents: balance,
      balanceDate: account.balanceDate,
      envelopes,
      allocatedCents,
      freeCents,
      shortfallCents: Math.max(0, allocatedCents - (balance ?? 0)),
      splitKey,
      freeBasisPoints:
        BASIS_POINTS_FULL - splitKey.reduce((s, k) => s + k.basisPoints, 0),
    }
  }

  /** What envelopes paid in `month` (default the current Paris month). */
  async month(
    requested: string | undefined,
    {
      now = new Date(),
      executor = this.db,
    }: { now?: Date; executor?: Executor } = {},
  ): Promise<EnvelopeMonthDto> {
    const month = requested ?? parisMonth(now)
    const { start, next } = monthBounds(month)
    const rows = await envelopePaid(executor, start, next)
    const ids = [...new Set(rows.map((row) => row.envelopeId))]
    const envelopes =
      ids.length === 0
        ? []
        : await this.toDtos(
            await executor.select().from(e).where(inArray(e.id, ids)),
            now,
            executor,
          )
    const items = paidItems(envelopes, rows)
    return {
      month,
      paidCents: items.reduce((s, item) => s + item.paidCents, 0),
      envelopes: items,
    }
  }

  /** What waits for the owner (ADR 0008 §7): see `envelopeOffers`. */
  offers(executor: Executor = this.db): Promise<EnvelopeOffersDto> {
    return envelopeOffers(executor, TRANSFER_MATCH_TOLERANCE_DAYS)
  }

  /* ==========================================================================
   * WRITE
   * ======================================================================= */

  async create(
    dto: CreateEnvelopeDto,
    { now = new Date() }: { now?: Date } = {},
  ): Promise<EnvelopeSummaryDto> {
    const id = await this.db.transaction(async (tx) => {
      await assertCategories(dto.categoryIds ?? [], tx)
      const [envelope] = await tx
        .insert(e)
        .values({
          name: dto.name,
          icon: dto.icon ?? null,
          color: dto.color ?? null,
          targetCents: dto.targetCents ?? null,
          dueDate: dto.dueDate ?? null,
        })
        .returning({ id: e.id })
<<<<<<< HEAD
      await this.setCategories(envelope.id, dto.categoryIds ?? [], tx)
      if (dto.estimate) await writeEstimate(tx, envelope.id, dto.estimate)
=======
      await setCategories(envelope.id, dto.categoryIds ?? [], tx)
      if (dto.estimate) await writeEstimate(envelope.id, dto.estimate, tx)
>>>>>>> 39ffadee (refactor(envelopes): split envelopes.service into offers, dtos, attach and store files (#973))
      const start = dto.start ?? []
      const accountIds = start.map((s) => s.accountId)
      if (new Set(accountIds).size !== accountIds.length) {
        throw new BadRequestException('start: one amount per account')
      }
      for (const s of start) {
        await lockAccount(s.accountId, tx)
        const free = await this.freeOn(s.accountId, tx)
        if (s.amountCents > free) {
          throw new BadRequestException(
            'start: more than the account has « libre »',
          )
        }
      }
      if (start.length > 0) {
        await tx.insert(m).values(
          start.map((s) => ({
            envelopeId: envelope.id,
            accountId: s.accountId,
            amountCents: s.amountCents,
            onDate: parisToday(now),
            reason: 'start' as const,
          })),
        )
      }
      return envelope.id
    })
    return this.detail(id, { now })
  }

  async update(
    id: string,
    dto: UpdateEnvelopeDto,
    { now = new Date() }: { now?: Date } = {},
  ): Promise<EnvelopeSummaryDto> {
    await this.db.transaction(async (tx) => {
      const existing = await findEnvelope(id, tx)
      const set: Partial<SelectEnvelope> = {}
      if (dto.name !== undefined) set.name = dto.name
      if (dto.icon !== undefined) set.icon = dto.icon
      if (dto.color !== undefined) set.color = dto.color
      if (dto.targetCents !== undefined) set.targetCents = dto.targetCents
      if (dto.dueDate !== undefined) set.dueDate = dto.dueDate
      if (dto.archived !== undefined) {
        set.archivedAt = dto.archived ? (existing.archivedAt ?? now) : null
      }
      if (Object.keys(set).length > 0) {
        await tx.update(e).set(set).where(eq(e.id, id))
      }
      if (dto.categoryIds !== undefined) {
        await assertCategories(dto.categoryIds, tx)
        await tx
          .delete(envelopeCategoriesTable)
          .where(eq(envelopeCategoriesTable.envelopeId, id))
        await setCategories(id, dto.categoryIds, tx)
      }
    })
    return this.detail(id, { now })
  }

  /**
   * Replaces an envelope's estimate (#940): its lines in order and its
   * margin. The target follows by a trigger (sum + margin); with no line
   * left, the target stays as it was and the margin goes.
   */
  async setEstimate(
    id: string,
    dto: SetEstimateDto,
    { now = new Date() }: { now?: Date } = {},
  ): Promise<EnvelopeDetailDto> {
    await this.db.transaction(async (tx) => {
<<<<<<< HEAD
      await this.find(id, tx)
      await writeEstimate(tx, id, dto)
=======
      await findEnvelope(id, tx)
      await writeEstimate(id, dto, tx)
>>>>>>> 39ffadee (refactor(envelopes): split envelopes.service into offers, dtos, attach and store files (#973))
    })
    return this.detail(id, { now })
  }

  /** Deletes an envelope and its ledger: its money goes back to « libre ». */
  async remove(id: string): Promise<void> {
    const deleted = await this.db
      .delete(e)
      .where(eq(e.id, id))
      .returning({ id: e.id })
    if (deleted.length === 0) throw new NotFoundException('Envelope not found')
  }

  /**
   * Moves money on one account between envelopes and « libre » (null). The
   * balance does not change; never more than the source holds there.
   */
  async move(
    dto: MoveEnvelopeMoneyDto,
    { now = new Date() }: { now?: Date } = {},
  ): Promise<AccountEnvelopesDto> {
    const from = dto.fromEnvelopeId ?? null
    const to = dto.toEnvelopeId ?? null
    if (from === to) {
      throw new BadRequestException(
        'fromEnvelopeId and toEnvelopeId are the same',
      )
    }
    await this.db.transaction(async (tx) => {
      await lockAccount(dto.accountId, tx)
      if (from !== null) await findEnvelope(from, tx)
      if (to !== null) {
        const target = await findEnvelope(to, tx)
        if (target.archivedAt !== null) {
          throw new BadRequestException(
            'Cannot move money into an archived envelope',
          )
        }
      }
      const available =
        from === null
          ? await this.freeOn(dto.accountId, tx)
          : ((await holdings(tx, dto.accountId)).get(
              key(from, dto.accountId),
            ) ?? 0)
      if (dto.amountCents > available) {
        throw new BadRequestException(
          from === null
            ? 'More than the account has « libre »'
            : 'More than the envelope holds on this account',
        )
      }
      const base = {
        accountId: dto.accountId,
        onDate: parisToday(now),
        reason: 'move' as const,
        note: dto.note ?? null,
      }
      const rows = []
      if (from !== null) {
        rows.push({
          ...base,
          envelopeId: from,
          amountCents: -dto.amountCents,
          counterEnvelopeId: to,
        })
      }
      if (to !== null) {
        rows.push({
          ...base,
          envelopeId: to,
          amountCents: dto.amountCents,
          counterEnvelopeId: from,
        })
      }
      await tx.insert(m).values(rows)
    })
    return this.forAccount(dto.accountId)
  }

  /**
   * Adds money to an envelope from « libre » on one account (#518): the one
   * move a `write` token may make, so the MCP never takes money out of one.
   */
  topUp(
    id: string,
    dto: TopUpEnvelopeDto,
    options: { now?: Date } = {},
  ): Promise<AccountEnvelopesDto> {
    return this.move(
      {
        accountId: dto.accountId,
        fromEnvelopeId: null,
        toEnvelopeId: id,
        amountCents: dto.amountCents,
        note: dto.note ?? null,
      },
      options,
    )
  }

  /** Replaces an account's split key. */
  async setSplitKey(
    accountId: string,
    dto: SetSplitKeyDto,
  ): Promise<AccountEnvelopesDto> {
    const ids = dto.shares.map((s) => s.envelopeId)
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('shares: one entry per envelope')
    }
    if (dto.shares.reduce((s, k) => s + k.basisPoints, 0) > BASIS_POINTS_FULL) {
      throw new BadRequestException('shares: more than 100 % in all')
    }
    await this.db.transaction((tx) => writeSplitKey(tx, accountId, dto.shares))
    return this.forAccount(accountId)
  }

  /**
   * Attaches an expense (the envelope pays it, or part of it) or a transfer
   * out (the envelope's money follows it to the other account).
   */
  async attach(
    envelopeId: string,
    dto: AttachTransactionDto,
  ): Promise<EnvelopeDetailDto> {
    await this.db.transaction((tx) => attachIn(tx, envelopeId, dto))
    return this.detail(envelopeId)
  }

  /**
   * Detaches a transaction (expense, transfer or saving split) from an
   * envelope. Refused (409) when the envelope would fall below zero on an
   * account: what came with the transaction was moved or spent since.
   */
  async detach(
    envelopeId: string,
    transactionId: string,
  ): Promise<EnvelopeDetailDto> {
    await this.db.transaction(async (tx) => {
      await findEnvelope(envelopeId, tx)
      const rows = await tx
        .select({ accountId: m.accountId, amountCents: m.amountCents })
        .from(m)
        .where(
          and(eq(m.envelopeId, envelopeId), eq(m.transactionId, transactionId)),
        )
      if (rows.length === 0) {
        throw new NotFoundException(
          'The transaction is not attached to this envelope',
        )
      }
      for (const accountId of new Set(rows.map((r) => r.accountId))) {
        await lockAccount(accountId, tx)
      }
      const held = await holdings(tx)
      for (const row of rows) {
        const after =
          (held.get(key(envelopeId, row.accountId)) ?? 0) - row.amountCents
        if (row.amountCents > 0 && after < 0) {
          throw new ConflictException(
            'The envelope would fall below zero on an account: move money back first',
          )
        }
      }
      await tx
        .delete(m)
        .where(
          and(eq(m.envelopeId, envelopeId), eq(m.transactionId, transactionId)),
        )
    })
    return this.detail(envelopeId)
  }

  /**
   * Confirms the split of a saving: the shares given, else the account's
   * key (each share rounded down to the cent, the rest « libre »).
   */
  async applySplit(
    transactionId: string,
    dto: ApplySplitDto,
  ): Promise<AccountEnvelopesDto> {
    const accountId = await this.db.transaction((tx) =>
      splitSavingIn(tx, transactionId, dto),
    )
    return this.forAccount(accountId)
  }

  /** « Non » to the envelope offers on a transaction. */
  async dismissOffer(transactionId: string): Promise<void> {
    await findTransaction(transactionId, this.db)
    await dismissIn(transactionId, this.db)
  }

  /** « Libre » of an account: its balance (0 when unknown) − its envelopes. */
  private async freeOn(accountId: string, executor: Executor) {
    const account = await this.accounts.findOne(accountId, executor)
<<<<<<< HEAD
    const [row] = await executor
      .select({
        cents: sql<number>`coalesce(sum(${m.amountCents}), 0)::bigint`.mapWith(
          Number,
        ),
      })
      .from(m)
      .where(eq(m.accountId, accountId))
    return (account.balanceCents ?? 0) - (row?.cents ?? 0)
  }

  /** Cents held per envelope and account (one account when given). */
  private async holdings(
    executor: Executor,
    accountId?: string,
  ): Promise<Holdings> {
    const rows = await executor
      .select({
        envelopeId: m.envelopeId,
        accountId: m.accountId,
        cents: sql<number>`sum(${m.amountCents})::bigint`.mapWith(Number),
      })
      .from(m)
      .where(accountId ? eq(m.accountId, accountId) : undefined)
      .groupBy(m.envelopeId, m.accountId)
    return new Map(rows.map((r) => [key(r.envelopeId, r.accountId), r.cents]))
  }

  private async splitKey(accountId: string, executor: Executor) {
    const k = envelopeSplitKeysTable
    return executor
      .select({
        envelopeId: k.envelopeId,
        basisPoints: k.basisPoints,
        active: sql<boolean>`${e.archivedAt} is null`,
        name: e.name,
      })
      .from(k)
      .innerJoin(e, eq(e.id, k.envelopeId))
      .where(eq(k.accountId, accountId))
      .then((rows) =>
        // Names are under the user's key (#746): sorted here, not in SQL.
        rows
          .sort(
            (a, b) =>
              b.basisPoints - a.basisPoints ||
              a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }),
          )
          .map((row) => ({
            envelopeId: row.envelopeId,
            basisPoints: row.basisPoints,
            active: row.active,
          })),
      )
  }

  private async assertCategories(ids: string[], executor: Executor) {
    if (ids.length === 0) return
    const found = await executor
      .select({ id: categoriesTable.id, kind: categoriesTable.kind })
      .from(categoriesTable)
      .where(inArray(categoriesTable.id, ids))
    if (found.length !== ids.length) {
      throw new BadRequestException('Unknown category in categoryIds')
    }
    if (found.some((c) => c.kind !== 'expense')) {
      throw new BadRequestException(
        'An envelope pays for expense categories only',
      )
    }
  }

  private async setCategories(id: string, ids: string[], executor: Executor) {
    if (ids.length === 0) return
    await executor
      .insert(envelopeCategoriesTable)
      .values(ids.map((categoryId) => ({ envelopeId: id, categoryId })))
  }

  private async toDtos(
    envelopes: SelectEnvelope[],
    now: Date,
    executor: Executor,
  ): Promise<EnvelopeSummaryDto[]> {
    if (envelopes.length === 0) return []
    const ids = envelopes.map((envelope) => envelope.id)
    const [held, paid, categories, accounts, estimateLines] = await Promise.all(
      [
        executor
          .select({
            envelopeId: m.envelopeId,
            accountId: m.accountId,
            cents: sql<number>`sum(${m.amountCents})::bigint`.mapWith(Number),
          })
          .from(m)
          .where(inArray(m.envelopeId, ids))
          .groupBy(m.envelopeId, m.accountId),
        executor
          .select({
            envelopeId: m.envelopeId,
            cents: sql<number>`(-sum(${m.amountCents}))::bigint`.mapWith(
              Number,
            ),
          })
          .from(m)
          .where(and(inArray(m.envelopeId, ids), eq(m.reason, 'spend')))
          .groupBy(m.envelopeId),
        executor
          .select({
            envelopeId: envelopeCategoriesTable.envelopeId,
            categoryId: envelopeCategoriesTable.categoryId,
          })
          .from(envelopeCategoriesTable)
          .where(inArray(envelopeCategoriesTable.envelopeId, ids)),
        executor
          .select({
            id: accountsTable.id,
            name: accountsTable.name,
            position: accountsTable.position,
          })
          .from(accountsTable),
        storedLines(executor, ids),
      ],
    )
    const accountOrder = new Map(
      [...accounts]
        .sort((a, b) => a.position - b.position)
        .map((a, index) => [a.id, { name: a.name, index }]),
    )
    const paidBy = new Map(paid.map((p) => [p.envelopeId, p.cents]))
    const payments = await linePayments(
      executor,
      estimateLines.map((line) => line.id),
    )
    const today = parisToday(now)

    return envelopes.map((envelope) => {
      const own = held
        .filter((h) => h.envelopeId === envelope.id && h.cents !== 0)
        .sort(
          (a, b) =>
            (accountOrder.get(a.accountId)?.index ?? 0) -
            (accountOrder.get(b.accountId)?.index ?? 0),
        )
      const totalCents = own.reduce((s, h) => s + h.cents, 0)
      const paidCents = paidBy.get(envelope.id) ?? 0
      const estimate = estimateFor(envelope, estimateLines, payments)
      return {
        id: envelope.id,
        name: envelope.name,
        icon: envelope.icon,
        color: envelope.color,
        targetCents: envelope.targetCents,
        dueDate: envelope.dueDate,
        archived: envelope.archivedAt !== null,
        categoryIds: categories
          .filter((c) => c.envelopeId === envelope.id)
          .map((c) => c.categoryId),
        totalCents,
        paidCents,
        putAsideCents: totalCents + paidCents,
        accounts: own.map((h) => ({
          accountId: h.accountId,
          accountName: accountOrder.get(h.accountId)?.name ?? '',
          amountCents: h.cents,
        })),
        // An itemised trip counts what is already paid (#940 follow-up).
        plan: envelopePlan(
          estimate
            ? totalCents + paidCents + estimate.paidOutsideCents
            : totalCents,
          envelope.targetCents,
          envelope.dueDate,
          today,
        ),
        estimate,
      }
    })
  }
}

/**
 * Each envelope's share of a saving by the key, rounded down to the cent
 * (the rest stays « libre »); zero shares left out.
 */
export function splitByKey(
  amountCents: number,
  key: readonly { envelopeId: string; basisPoints: number }[],
): { envelopeId: string; amountCents: number }[] {
  return key
    .map((k) => ({
      envelopeId: k.envelopeId,
      amountCents: Math.floor(
        (amountCents * k.basisPoints) / BASIS_POINTS_FULL,
      ),
    }))
    .filter((share) => share.amountCents > 0)
}

=======
    return (
      (account.balanceCents ?? 0) - (await allocatedOn(accountId, executor))
    )
  }

  private toDtos(envelopes: SelectEnvelope[], now: Date, executor: Executor) {
    const today = parisToday(now)
    return toDtos(executor, envelopes, (totalCents, envelope) =>
      envelopePlan(totalCents, envelope.targetCents, envelope.dueDate, today),
    )
  }
}

>>>>>>> 39ffadee (refactor(envelopes): split envelopes.service into offers, dtos, attach and store files (#973))
/** Progress and the monthly amount needed (« 221 € par mois pendant 7 mois »). */
export function envelopePlan(
  totalCents: number,
  targetCents: number | null,
  dueDate: string | null,
  today: string,
): EnvelopePlanDto {
  const left = dueDate === null ? null : monthsLeft(today, dueDate)
  const targetDatePassed = dueDate !== null && dueDate < today
  if (targetCents === null) {
    return {
      remainingCents: null,
      progressRatio: null,
      reached: false,
      monthsLeft: left,
      targetDatePassed,
      requiredMonthlyCents: null,
    }
  }
  const remainingCents = Math.max(0, targetCents - totalCents)
  const reached = remainingCents === 0
  return {
    remainingCents,
    progressRatio: totalCents / targetCents,
    reached,
    monthsLeft: left,
    targetDatePassed,
    requiredMonthlyCents:
      left === null || left === 0
        ? null
        : reached
          ? 0
          : Math.ceil(remainingCents / left),
  }
}
