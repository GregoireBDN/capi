import { asc, desc, eq, inArray, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { blankInJob } from '#/database/schema/encrypted'
import {
  envelopeBudgetLinesTable,
  envelopeLinePaymentsTable,
  envelopeMovementsTable,
  envelopesTable,
  transactionLinesView,
  transactionsTable,
} from '#/database/schema'
import {
  BASIS_POINTS_FULL,
  type EnvelopeEstimateDto,
  type EstimateLinePaymentDto,
  type SetEstimateDto,
} from './dto/envelope.dto'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

const lines = envelopeBudgetLinesTable
const p = envelopeLinePaymentsTable

/** An estimate line as stored, before what was paid for it. */
export interface StoredLine {
  id: string
  envelopeId: string
  label: string
  icon: string | null
  amountCents: number
}

/** An expense paid for a line, with the line it pays. */
export type LinePayment = EstimateLinePaymentDto & { lineId: string }

/**
 * Replaces an envelope's estimate (#940): its lines in order and its margin.
 * A line keeps its row, and so the expenses paid for it, when the input names
 * its id or, without one, its exact name (the MCP sends names only); the
 * others are new, and the lines left out go with their links.
 */
export async function writeEstimate(
  tx: Tx,
  envelopeId: string,
  dto: SetEstimateDto,
): Promise<void> {
  const existing = await tx
    .select({ id: lines.id, label: lines.label })
    .from(lines)
    .where(eq(lines.envelopeId, envelopeId))
  const free = new Map(existing.map((line) => [line.id, line.label]))
  const kept = dto.lines.map((line) => {
    const byId = line.id !== undefined && free.has(line.id) ? line.id : null
    const id =
      byId ??
      (line.id === undefined
        ? [...free].find(([, label]) => label === line.label)?.[0]
        : undefined)
    if (id !== undefined) free.delete(id)
    return id ?? null
  })
  if (free.size > 0) {
    await tx.delete(lines).where(inArray(lines.id, [...free.keys()]))
  }
  for (const [position, line] of dto.lines.entries()) {
    const values = {
      label: line.label,
      icon: line.icon ?? null,
      amountCents: line.amountCents,
      position,
    }
    const id = kept[position]
    if (id === null) {
      await tx.insert(lines).values({ envelopeId, ...values })
    } else {
      await tx.update(lines).set(values).where(eq(lines.id, id))
    }
  }
  await tx
    .update(envelopesTable)
    .set({
      estimateMarginBp: dto.lines.length > 0 ? (dto.marginBp ?? null) : null,
    })
    .where(eq(envelopesTable.id, envelopeId))
}

/** The estimate lines of some envelopes, in their order. */
export function storedLines(
  executor: Executor,
  envelopeIds: string[],
): Promise<StoredLine[]> {
  return executor
    .select({
      id: lines.id,
      envelopeId: lines.envelopeId,
      label: blankInJob(lines.label),
      icon: lines.icon,
      amountCents: lines.amountCents,
    })
    .from(lines)
    .where(inArray(lines.envelopeId, envelopeIds))
    .orderBy(asc(lines.position), asc(lines.createdAt), asc(lines.id))
}

/**
 * The expenses paid for some lines, latest first: each the owner's part of
 * its expense lines (`transaction_lines`), and whether the line's envelope
 * paid it with its own money too.
 */
export async function linePayments(
  executor: Executor,
  lineIds: string[],
): Promise<LinePayment[]> {
  if (lineIds.length === 0) return []
  const t = transactionsTable
  const l = transactionLinesView
  const m = envelopeMovementsTable
  const rows = await executor
    .select({
      lineId: p.lineId,
      transactionId: t.id,
      merchant: blankInJob(t.merchant),
      rawLabel: blankInJob(t.rawLabel),
      bookingDate: t.bookingDate,
      paidCents:
        sql<number>`coalesce((select -sum(${l.amountCents}) from ${l} where ${l.id} = ${t.id} and ${l.kind} = 'expense'), 0)::bigint`.mapWith(
          Number,
        ),
      viaEnvelope: sql<boolean>`exists (select 1 from ${m} where ${m.transactionId} = ${t.id} and ${m.reason} = 'spend' and ${m.envelopeId} = ${lines.envelopeId})`,
    })
    .from(p)
    .innerJoin(t, eq(t.id, p.transactionId))
    .innerJoin(lines, eq(lines.id, p.lineId))
    .where(inArray(p.lineId, lineIds))
    .orderBy(desc(t.bookingDate), desc(t.createdAt))
  return rows.map(({ merchant, rawLabel, ...row }) => ({
    ...row,
    label: merchant ?? rawLabel,
  }))
}

/**
 * An envelope's estimate (#940): its lines with what was paid for each, the
 * margin in cents rounded like the database's `round()` (half away from
 * zero), their total, and what was paid in all and outside its money.
 */
export function estimateOf(
  estimateLines: Omit<StoredLine, 'envelopeId'>[],
  marginBp: number | null,
  payments: readonly LinePayment[] = [],
): EnvelopeEstimateDto | null {
  if (estimateLines.length === 0) return null
  const sum = estimateLines.reduce((s, line) => s + line.amountCents, 0)
  const marginCents = Math.round((sum * (marginBp ?? 0)) / BASIS_POINTS_FULL)
  const withPaid = estimateLines.map((line) => {
    const own = payments
      .filter((payment) => payment.lineId === line.id)
      .map(({ lineId: _, ...payment }) => payment)
    return {
      ...line,
      paidCents: own.reduce((s, payment) => s + payment.paidCents, 0),
      payments: own,
    }
  })
  return {
    lines: withPaid,
    marginBp,
    marginCents,
    totalCents: sum + marginCents,
    paidCents: withPaid.reduce((s, line) => s + line.paidCents, 0),
    paidOutsideCents: payments
      .filter((payment) => !payment.viaEnvelope)
      .reduce((s, payment) => s + payment.paidCents, 0),
  }
}

/** One envelope's estimate, out of the lines and payments of several. */
export function estimateFor(
  envelope: { id: string; estimateMarginBp: number | null },
  allLines: readonly StoredLine[],
  allPayments: readonly LinePayment[],
): EnvelopeEstimateDto | null {
  const own = allLines.filter((line) => line.envelopeId === envelope.id)
  const ids = new Set(own.map((line) => line.id))
  return estimateOf(
    own.map(({ envelopeId: _, ...line }) => line),
    envelope.estimateMarginBp,
    allPayments.filter((payment) => ids.has(payment.lineId)),
  )
}
