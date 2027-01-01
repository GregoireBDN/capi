import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { and, eq, inArray, isNotNull } from 'drizzle-orm'
import { AfterFilingHooks } from '#/common/hooks/after-filing'
import {
  DatabaseService,
  type DatabaseTransaction,
} from '#/database/database.service'
import {
  envelopeBudgetLinesTable,
  envelopeLinePaymentsTable,
  envelopesTable,
  monthClosesTable,
  transactionsTable,
} from '#/database/schema'
import { keepSeriesRows } from '#/recurring'
import { type TransactionDto, TransactionsService } from '#/transactions'
import { candidatesOf, type Executor, expectedRows } from './candidates'
import { compare, type MergeRow, sidesOf } from './compare'
import type {
  MergeCandidateDto,
  MergeCandidatesDto,
  MergePreviewDto,
  MergeTransactionDto,
} from './transaction-merge.dto'
import { type Decided, lockRows, writeMerge } from './writes'

const BLOCKED = {
  month_closed: 'The month is closed: reopen it first',
  both_settled: 'Both operations have a share already repaid',
} as const

/** A merge looked at: both sides read, and what it would do. */
interface Looked {
  preview: MergePreviewDto
  expected: MergeRow
  bank: MergeRow
}

/**
 * « Fusionner avec l'opération de la banque »: an expected charge (« Prévu »)
 * an import left beside its bank row. Never logs labels or amounts.
 */
@Injectable()
export class TransactionMergeService {
  constructor(
    private readonly database: DatabaseService,
    @Optional() private readonly filed?: AfterFilingHooks,
  ) {}

  candidates(id: string): Promise<MergeCandidatesDto> {
    return this.candidatesIn(this.database.db, id)
  }

  async preview(id: string, transactionId: string): Promise<MergePreviewDto> {
    return (await this.look(this.database.db, id, transactionId)).preview
  }

  /** All or nothing: both rows are locked, then looked at again. */
  merge(id: string, dto: MergeTransactionDto): Promise<TransactionDto> {
    return this.database.db.transaction(async (tx) => {
      await lockRows(tx, [id, dto.transactionId])
      const { preview, expected, bank } = await this.look(
        tx,
        id,
        dto.transactionId,
      )
      if (preview.blockedBy) {
        throw new ConflictException(BLOCKED[preview.blockedBy])
      }
      const sides = sidesOf(expected, bank, dto.choices)
      const missing = preview.conflicts.filter((c) => sides[c.field] === 'ask')
      if (missing.length > 0) {
        throw new ConflictException(
          `Choose which value to keep: ${missing.map((c) => c.field).join(', ')}`,
        )
      }
      const [{ item, on }] = await expectedRows(tx, [id])
      const absorbed = {
        ...expected,
        expected: { recurringItemId: item.id, on, byAmount: item.byAmount },
      }
      await writeMerge(tx, { expected, bank, absorbed }, sides as Decided)
      // The shares of the category it ends in (#1879).
      await this.filed?.run(tx)
      // The series gained a row: kept for the jobs (#1376).
      await keepSeriesRows(tx)
      return this.transactionsIn(tx).findOne(bank.id)
    })
  }

  private transactionsIn(executor: Executor): TransactionsService {
    return new TransactionsService(
      DatabaseService.within(executor as DatabaseTransaction),
    )
  }

  private async candidatesIn(
    executor: Executor,
    id: string,
  ): Promise<MergeCandidatesDto> {
    const found = (await candidatesOf(executor, [id])).get(id)
    if (found) return found
    const [row] = await executor
      .select({ id: transactionsTable.id })
      .from(transactionsTable)
      .where(eq(transactionsTable.id, id))
    if (!row) throw new NotFoundException('Transaction not found')
    throw new BadRequestException('Only an expected charge can be merged')
  }

  private async look(
    executor: Executor,
    id: string,
    transactionId: string,
  ): Promise<Looked> {
    const { expected: entry, candidates } = await this.candidatesIn(
      executor,
      id,
    )
    const kept = candidates.find((c) => c.id === transactionId)
    if (!kept) {
      throw new BadRequestException(
        'This operation is not one the expected charge can be merged with',
      )
    }
    const expected = await this.row(executor, id)
    const bank = await this.row(executor, transactionId)
    const closed = await this.monthClosed(executor, entry.bookingDate, kept)
    return {
      expected,
      bank,
      preview: {
        expected: entry,
        kept,
        ...compare(expected, bank, closed),
      },
    }
  }

  /** One side as the app lists it, with its envelope's words. */
  private async row(executor: Executor, id: string): Promise<MergeRow> {
    const dto = await this.transactionsIn(executor).findOne(id)
    const [envelope] =
      dto.envelopeId === null
        ? []
        : await executor
            .select({ name: envelopesTable.name })
            .from(envelopesTable)
            .where(eq(envelopesTable.id, dto.envelopeId))
    const [line] = await executor
      .select({ label: envelopeBudgetLinesTable.label })
      .from(envelopeLinePaymentsTable)
      .innerJoin(
        envelopeBudgetLinesTable,
        eq(envelopeBudgetLinesTable.id, envelopeLinePaymentsTable.lineId),
      )
      .where(eq(envelopeLinePaymentsTable.transactionId, id))
    return {
      ...dto,
      envelopeName: envelope?.name ?? null,
      lineLabel: line?.label ?? null,
    }
  }

  private async monthClosed(
    executor: Executor,
    day: string,
    kept: MergeCandidateDto,
  ): Promise<boolean> {
    const months = [day.slice(0, 7), kept.bookingDate.slice(0, 7)]
    const [closed] = await executor
      .select({ id: monthClosesTable.id })
      .from(monthClosesTable)
      .where(
        and(
          inArray(monthClosesTable.month, months),
          isNotNull(monthClosesTable.closedAt),
        ),
      )
      .limit(1)
    return closed !== undefined
  }
}
