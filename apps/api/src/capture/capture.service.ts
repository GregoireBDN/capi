import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, eq, inArray, sql } from 'drizzle-orm'
import {
  CategorizationRulesService,
  fileTransaction,
  defaultKind,
  type RuleSet,
} from '#/categories'
import { parisToday } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import {
  categoriesTable,
  type DeclinedDoubt,
  PENDING_DOUBTS,
  transactionsTable,
} from '#/database/schema'
import {
  checkDate,
  defaultAccount,
  inCaptureInbox,
  manualDedupeHash,
} from '#/transactions'
import { rowAlreadyThere } from './capture-already'
import { readCapturedAmount } from './capture-amount'
import {
  cardKey,
  checkCardAccount,
  knownCards,
  type KnownCard,
  placeCard,
} from './capture-cards'
import { markPaidAgain, pendingDoubt } from './declined-doubt'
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
  /** The first checking account: a line without a known card goes there. */
  accountId: string
  /** The cards already placed (#1018): their lines go to their account. */
  cards: Map<string, KnownCard>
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

/** Every line read and checked before anything is written. */
function readLines(lines: readonly CaptureLineDto[], now: Date): ReadLine[] {
  return lines.map((line): ReadLine => {
    const amount = readCapturedAmount(line.amount, line.currency)
    return {
      line,
      day: checkDate(line.day ?? parisToday(now), now),
      ...amount,
    }
  })
}

/** A doubt answered by filing the line; no doubt stays none. */
const keptDoubt = sql<DeclinedDoubt | null>`case when ${transactionsTable.declinedDoubt} is null then null else 'kept'::declined_doubt end`

/**
 * Payments captured on the phone (#1017): each line becomes a manual
 * transaction « à confirmer » on the first checking account, filed by the
 * first matching rule or left for review, and absorbed by its bank row when
 * the statement is imported (`imports/reconcile/`). A capture key may only
 * call `capture`; reading and confirming the inbox is the owner's, or their
 * assistant's with a write token (#1249).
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
    const read = readLines(dto.lines, now)
    const lines = await this.db.transaction(async (tx) => {
      const target = await this.targetOf(tx)
      const written: CaptureResultDto['lines'] = []
      for (const entry of read) {
        written.push(await this.write(tx, target, entry))
      }
      return written
    })
    return { lines }
  }

  /**
   * Payments read from an image (#1020): each one already there (captured
   * another way, or imported) is skipped, so sharing the same screenshot
   * twice adds nothing; two identical payments of a screen stay two. All
   * lines or none, like `capture`.
   */
  async captureNew(
    lines: readonly CaptureLineDto[],
    now: Date = new Date(),
  ): Promise<{ created: string[]; skipped: number }> {
    const read = readLines(lines, now)
    return this.db.transaction(async (tx) => {
      const target = await this.targetOf(tx)
      const taken: string[] = []
      const created: string[] = []
      for (const entry of read) {
        const there = await rowAlreadyThere(
          tx,
          {
            ...entry,
            accountId: this.accountOf(target, entry.line),
            merchant: entry.line.merchant,
          },
          taken,
        )
        if (there) {
          taken.push(there)
          continue
        }
        const { id } = await this.write(tx, target, entry)
        taken.push(id)
        created.push(id)
      }
      return { created, skipped: read.length - created.length }
    })
  }

  private async targetOf(tx: Tx): Promise<WriteTarget> {
    return {
      accountId: await defaultAccount(tx),
      cards: await knownCards(tx),
      ruleSet: await this.rules.loadRuleSet(tx),
    }
  }

  /** A line's account: its card's when the card is placed, else the default. */
  private accountOf(target: WriteTarget, line: CaptureLineDto): string {
    return (
      (line.card && target.cards.get(cardKey(line.card))?.accountId) ??
      target.accountId
    )
  }

  private async write(
    tx: Tx,
    target: WriteTarget,
    entry: ReadLine,
  ): Promise<CaptureResultDto['lines'][number]> {
    const { line } = entry
    const { ruleSet } = target
    const accountId = this.accountOf(target, line)
    const t = transactionsTable
    const [existing] = await tx
      .select({ id: t.id })
      .from(t)
      .where(eq(t.captureKey, line.key))
    if (existing) return { id: existing.id, created: false }
    const match = fileTransaction(
      {
        accountId,
        rawLabel: line.merchant,
        merchant: line.merchant,
        amountCents: entry.amountCents,
      },
      ruleSet,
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
        autoFiled: match?.autoFiled ?? false,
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
    if (row) {
      if (line.source === 'apple_pay') {
        await markPaidAgain(tx, {
          ...entry,
          id: row.id,
          merchant: line.merchant,
        })
      }
      return { id: row.id, created: true }
    }
    const [raced] = await tx
      .select({ id: t.id })
      .from(t)
      .where(eq(t.captureKey, line.key))
    return { id: raced.id, created: false }
  }

  /**
   * The lines waiting in « Paiements notés », oldest first: to file, or maybe
   * declined (#1865).
   */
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
        doubt: t.declinedDoubt,
      })
      .from(t)
      .where(inCaptureInbox())
      .orderBy(asc(t.bookingDate), asc(t.createdAt), asc(t.id))
    const cards = rows.some((row) => row.card !== null)
      ? await knownCards(this.db)
      : new Map<string, KnownCard>()
    // Both states are a captured line's only (database rules), so every row
    // has its source.
    return {
      lines: rows.flatMap(({ source, doubt, ...row }) =>
        source === null
          ? []
          : [
              {
                ...row,
                source,
                doubt: pendingDoubt(doubt),
                newCard: row.card !== null && !cards.has(cardKey(row.card)),
              },
            ],
      ),
    }
  }

  /**
   * Takes a line out of « Paiements notés », filed in `categoryId` when given
   * (its kind follows the category, #368), on `accountId` when given: a
   * line's card is then placed on that account (#1018). Filing a maybe
   * declined one keeps it (#1865).
   */
  async confirm(id: string, dto: ConfirmCaptureDto): Promise<void> {
    await this.db.transaction(async (tx) => {
      const t = transactionsTable
      if (dto.accountId) await this.moveLine(tx, id, dto.accountId)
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
          // Filed: not declined, and the question never comes back.
          declinedDoubt: keptDoubt,
          ...(dto.categoryId
            ? {
                categoryId: dto.categoryId,
                ruleId: null,
                autoFiled: false,
                needsReview: false,
              }
            : {}),
        })
        .where(and(eq(t.id, id), inCaptureInbox()))
        .returning({ id: t.id })
      if (!row) throw new NotFoundException('No captured line to confirm')
    })
  }

  /**
   * « Garder » (#1865): the payment was not declined. The question goes for
   * good; a line not filed yet stays in « Paiements notés » for its category.
   */
  async keep(id: string): Promise<void> {
    const t = transactionsTable
    const [row] = await this.db
      .update(t)
      .set({ declinedDoubt: 'kept' })
      .where(and(eq(t.id, id), inArray(t.declinedDoubt, [...PENDING_DOUBTS])))
      .returning({ id: t.id })
    if (!row) throw new NotFoundException('No maybe declined payment')
  }

  /** A waiting line onto the account it came from, with its card if any. */
  private async moveLine(tx: Tx, id: string, accountId: string) {
    const t = transactionsTable
    const [line] = await tx
      .select({ card: t.captureCard })
      .from(t)
      .where(and(eq(t.id, id), inCaptureInbox()))
    if (!line) throw new NotFoundException('No captured line to confirm')
    if (line.card !== null) return placeCard(tx, line.card, accountId)
    await checkCardAccount(tx, accountId)
    await tx.update(t).set({ accountId }).where(eq(t.id, id))
  }
}
