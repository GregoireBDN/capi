import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, inArray } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import {
  envelopeBudgetLinesTable,
  envelopeLinePaymentsTable,
  transactionsTable,
} from '#/database/schema'
import type { EnvelopeDetailDto, LinkLinePaymentDto } from './dto/envelope.dto'
import { EnvelopesService } from './envelopes.service'

const lines = envelopeBudgetLinesTable
const p = envelopeLinePaymentsTable

/**
 * What is already paid for an envelope's estimate (#940 follow-up): an
 * expense linked to one of its lines (« acompte des refuges »), shown as paid
 * there whether or not the envelope's money paid it. A plan only: no
 * balance, budget or statistic reads these links.
 */
@Injectable()
export class LinePaymentsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly envelopes: EnvelopesService,
  ) {}

  /** Links an expense to a line of the envelope (moving it from another). */
  async link(
    envelopeId: string,
    dto: LinkLinePaymentDto,
  ): Promise<EnvelopeDetailDto> {
    await this.database.db.transaction(async (tx) => {
      const [line] = await tx
        .select({ id: lines.id })
        .from(lines)
        .where(and(eq(lines.id, dto.lineId), eq(lines.envelopeId, envelopeId)))
      if (!line) throw new NotFoundException('Estimate line not found')
      const [expense] = await tx
        .select({ kind: transactionsTable.kind })
        .from(transactionsTable)
        .where(eq(transactionsTable.id, dto.transactionId))
      if (!expense) throw new NotFoundException('Transaction not found')
      if (expense.kind !== 'expense') {
        throw new BadRequestException('Only an expense pays for a line')
      }
      await tx
        .insert(p)
        .values({ lineId: line.id, transactionId: dto.transactionId })
        .onConflictDoUpdate({
          target: [p.userId, p.transactionId],
          set: { lineId: line.id },
        })
    })
    return this.envelopes.detail(envelopeId)
  }

  /** Unlinks an expense from the envelope's estimate; the expense stays. */
  async unlink(
    envelopeId: string,
    transactionId: string,
  ): Promise<EnvelopeDetailDto> {
    const own = this.database.db
      .select({ id: lines.id })
      .from(lines)
      .where(eq(lines.envelopeId, envelopeId))
    const deleted = await this.database.db
      .delete(p)
      .where(and(eq(p.transactionId, transactionId), inArray(p.lineId, own)))
      .returning({ id: p.id })
    if (deleted.length === 0) {
      throw new NotFoundException('Not paid for this envelope')
    }
    return this.envelopes.detail(envelopeId)
  }
}
