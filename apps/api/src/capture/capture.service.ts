import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, eq } from 'drizzle-orm'
import {
  CategorizationRulesService,
  categorize,
  defaultKind,
  type RuleSet,
} from '#/categories'
import { parisToday } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import { categoriesTable, transactionsTable } from '#/database/schema'
import { checkDate, defaultAccount, manualDedupeHash } from '#/transactions'
import { readCapturedAmount } from './capture-amount'
import type {
  CaptureDto,
  CaptureInboxDto,
  CaptureLineDto,
  CaptureResultDto,
  ConfirmCaptureDto,
} from './dto/capture.dto'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** Where the lines go and the rules that file them, read once a call. */
interface WriteTarget {
  accountId: string
  ruleSet: RuleSet
}

/** A line read and checked before anything is written. */
interface ReadLine {
  line: CaptureLineDto
  day: string
  amountCents: number
  capturedAmount: string | null
  capturedCurrency: string | null
}

/**
 * Payments captured on the phone (#1017): each line becomes a manual
 * transaction « à confirmer » on the first checking account, filed by the
 * first matching rule or left for review, and absorbed by its bank row when
 * the statement is imported (`imports/reconcile/`). A capture key may only
 * call `capture`; reading and confirming the inbox is the owner's.
 */
@Injectable()
export class CaptureService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rules: CategorizationRulesService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  /**
   * Writes every line or none: a bad amount or a future day refuses the
   * whole call before any row. A key already sent gives back its line.
   */
  async capture(
    dto: CaptureDto,
    now: Date = new Date(),
  ): Promise<CaptureResultDto> {
    const read = dto.lines.map((line): ReadLine => {
      const amount = readCapturedAmount(line.amount, line.currency)
      return {
        line,
        day: checkDate(line.day ?? parisToday(now), now),
        ...amount,
      }
    })
    const lines = await this.db.transaction(async (tx) => {
      const accountId = await defaultAccount(tx)
      const ruleSet = await this.rules.loadRuleSet(tx)
      const written: CaptureResultDto['lines'] = []
      for (const entry of read) {
        written.push(await this.write(tx, { accountId, ruleSet }, entry))
      }
      return written
    })
    return { lines }
  }

  private async write(
    tx: Tx,
    target: WriteTarget,
    entry: ReadLine,
  ): Promise<CaptureResultDto['lines'][number]> {
    const { line } = entry
    const { accountId, ruleSet } = target
    const t = transactionsTable
    const [existing] = await tx
      .select({ id: t.id })
      .from(t)
      .where(eq(t.captureKey, line.key))
    if (existing) return { id: existing.id, created: false }
    const match = categorize(
      {
        accountId,
        rawLabel: line.merchant,
        merchant: line.merchant,
        amountCents: entry.amountCents,
      },
      ruleSet.rules,
      ruleSet.categoriesById,
    )
    const sign =
      entry.amountCents || (entry.capturedAmount?.startsWith('-') ? -1 : 1)
    const [row] = await tx
      .insert(t)
      .values({
        accountId,
        bookingDate: entry.day,
        amountCents: entry.amountCents,
        rawLabel: line.merchant,
        merchant: match?.merchant ?? line.merchant,
        kind: match?.kind ?? defaultKind(sign),
        categoryId: match?.categoryId ?? null,
        ruleId: match?.ruleId ?? null,
        counterpartAccountId: match?.counterpartAccountId ?? null,
        needsReview: match === null,
        manual: true,
        dedupeHash: manualDedupeHash(),
        captureSource: line.source,
        toConfirm: true,
        captureKey: line.key,
        captureCard: line.card ?? null,
        capturedAmount: entry.capturedAmount,
        capturedCurrency: entry.capturedCurrency,
      })
      // A retry racing the first send: the first one wins.
      .onConflictDoNothing({ target: [t.userId, t.captureKey] })
      .returning({ id: t.id })
    if (row) return { id: row.id, created: true }
    const [raced] = await tx
      .select({ id: t.id })
      .from(t)
      .where(eq(t.captureKey, line.key))
    return { id: raced.id, created: false }
  }

  /** The lines waiting in « À confirmer », oldest first. */
  async inbox(): Promise<CaptureInboxDto> {
    const t = transactionsTable
    const rows = await this.db
      .select({
        id: t.id,
        day: t.bookingDate,
        amountCents: t.amountCents,
        merchant: t.rawLabel,
        card: t.captureCard,
        source: t.captureSource,
        capturedAmount: t.capturedAmount,
        capturedCurrency: t.capturedCurrency,
        categoryId: t.categoryId,
        accountId: t.accountId,
      })
      .from(t)
      .where(eq(t.toConfirm, true))
      .orderBy(asc(t.bookingDate), asc(t.createdAt), asc(t.id))
    // `to_confirm` is a captured line's state only (database rule), so
    // every row has its source.
    return {
      lines: rows.flatMap(({ source, ...row }) =>
        source === null ? [] : [{ ...row, source }],
      ),
    }
  }

  /**
   * Takes a line out of « À confirmer », filed in `categoryId` when given
   * (its kind follows the category, #368).
   */
  async confirm(id: string, dto: ConfirmCaptureDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      const t = transactionsTable
      if (dto.categoryId) {
        const [category] = await tx
          .select({ id: categoriesTable.id })
          .from(categoriesTable)
          .where(eq(categoriesTable.id, dto.categoryId))
        if (!category) throw new BadRequestException('Unknown category')
      }
      const [row] = await tx
        .update(t)
        .set({
          toConfirm: false,
          ...(dto.categoryId
            ? { categoryId: dto.categoryId, ruleId: null, needsReview: false }
            : {}),
        })
        .where(and(eq(t.id, id), eq(t.toConfirm, true)))
        .returning({ id: t.id })
      if (!row) throw new NotFoundException('No captured line to confirm')
    })
  }
}
