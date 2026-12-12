import { BadRequestException, ConflictException } from '@nestjs/common'
import { and, eq, inArray } from 'drizzle-orm'
import type { AttachTransactionDto } from './dto/envelope.dto'
import {
  findEnvelope,
  findTransaction,
  holdings,
  key,
  lockAccount,
  m,
  ownPart,
  type Tx,
} from './envelope-store'

type Row = Awaited<ReturnType<typeof findTransaction>> & { accountId: string }
type Attach = {
  envelopeId: string
  row: Row
  asked?: number | null
  held: number
}

/** Refuses an amount over the limit, over what the envelope holds, or none. */
function checkAmount(
  amount: number,
  { limit, held, over }: { limit: number; held: number | null; over: string },
) {
  if (amount > limit) throw new BadRequestException(over)
  if (held !== null && amount > held) {
    throw new BadRequestException(
      'More than the envelope holds on this account',
    )
  }
  if (amount <= 0) {
    throw new BadRequestException('The envelope holds nothing on this account')
  }
}

/** The envelope pays an expense, or part of it (a refund gives back). */
async function attachExpense(tx: Tx, { envelopeId, row, asked, held }: Attach) {
  const own = await ownPart(row.id, tx)
  if (own === 0 || Math.sign(own) !== Math.sign(row.amountCents)) {
    throw new BadRequestException('Nothing of this expense is yours to pay')
  }
  const refund = own > 0
  const limit = Math.abs(own)
  const amount = asked ?? (refund ? limit : Math.min(limit, held))
  checkAmount(amount, {
    limit,
    held: refund ? null : held,
    over: 'More than your part of the expense',
  })
  await tx.insert(m).values({
    envelopeId,
    accountId: row.accountId,
    amountCents: refund ? amount : -amount,
    onDate: row.bookingDate,
    reason: 'spend',
    transactionId: row.id,
  })
}

/** The envelope's money follows a transfer out to the other account. */
async function attachTransfer(
  tx: Tx,
  { envelopeId, row, asked, held }: Attach,
) {
  const counterpart = row.counterpartAccountId
  if (counterpart === null) {
    throw new BadRequestException(
      'Link the transfer to its other account first',
    )
  }
  const limit = -row.amountCents
  const amount = asked ?? Math.min(limit, held)
  checkAmount(amount, { limit, held, over: 'More than the transfer' })
  const base = {
    envelopeId,
    onDate: row.bookingDate,
    reason: 'transfer' as const,
    transactionId: row.id,
  }
  await tx.insert(m).values([
    { ...base, accountId: row.accountId, amountCents: -amount },
    { ...base, accountId: counterpart, amountCents: amount },
  ])
}

/** The transaction, locked on its account and not yet attached anywhere. */
async function freeTransaction(tx: Tx, transactionId: string): Promise<Row> {
  const row = await findTransaction(transactionId, tx)
  const accountId = row.accountId
  if (accountId === null) {
    throw new BadRequestException(
      'An expense paid by someone else left no account of yours',
    )
  }
  await lockAccount(accountId, tx)
  const existing = await tx
    .select({ id: m.id })
    .from(m)
    .where(
      and(
        eq(m.transactionId, row.id),
        inArray(m.reason, ['spend', 'transfer']),
      ),
    )
  if (existing.length > 0) {
    throw new ConflictException(
      'The transaction is already attached to an envelope',
    )
  }
  return { ...row, accountId }
}

/**
 * Attaches an expense (the envelope pays it, or part of it) or a transfer
 * out (the envelope's money follows it to the other account).
 */
export async function attachIn(
  tx: Tx,
  envelopeId: string,
  dto: AttachTransactionDto,
) {
  const envelope = await findEnvelope(envelopeId, tx)
  if (envelope.archivedAt !== null) {
    throw new BadRequestException('The envelope is archived')
  }
  const row = await freeTransaction(tx, dto.transactionId)
  const held =
    (await holdings(tx, row.accountId)).get(key(envelopeId, row.accountId)) ?? 0
  const attach = { envelopeId, row, asked: dto.amountCents, held }
  if (row.kind === 'expense') return attachExpense(tx, attach)
  if (row.kind === 'transfer' && row.amountCents < 0) {
    return attachTransfer(tx, attach)
  }
  throw new BadRequestException(
    'Only an expense or a transfer out can be attached (a saving is split)',
  )
}
