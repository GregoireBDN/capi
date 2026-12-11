import { BadRequestException, NotFoundException } from '@nestjs/common'
import { and, eq, inArray, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  envelopeBudgetLinesTable,
  envelopeCategoriesTable,
  envelopeMovementsTable,
  envelopeOfferDismissalsTable,
  envelopeSplitKeysTable,
  envelopesTable,
  transactionLinesView,
  transactionsTable,
  type SelectEnvelope,
} from '#/database/schema'
import {
  BASIS_POINTS_FULL,
  type EnvelopeEstimateDto,
  type SetEstimateDto,
} from './dto/envelope.dto'

export type Db = PostgresJsDatabase<typeof schema>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type Executor = Db | Tx

export const m = envelopeMovementsTable
export const e = envelopesTable
export const lines = envelopeBudgetLinesTable

/** `${envelopeId}|${accountId}` → cents held there. */
export type Holdings = Map<string, number>
export const key = (envelopeId: string, accountId: string) =>
  `${envelopeId}|${accountId}`

export async function findEnvelope(
  id: string,
  executor: Executor,
): Promise<SelectEnvelope> {
  const [envelope] = await executor.select().from(e).where(eq(e.id, id))
  if (!envelope) throw new NotFoundException('Envelope not found')
  return envelope
}

export async function findTransaction(id: string, executor: Executor) {
  const t = transactionsTable
  const [row] = await executor
    .select({
      id: t.id,
      accountId: t.accountId,
      kind: t.kind,
      amountCents: t.amountCents,
      bookingDate: t.bookingDate,
      counterpartAccountId: t.counterpartAccountId,
    })
    .from(t)
    .where(eq(t.id, id))
  if (!row) throw new NotFoundException('Transaction not found')
  return row
}

/** The owner's part of an expense's expense lines (signed). */
export async function ownPart(transactionId: string, executor: Executor) {
  const l = transactionLinesView
  const [row] = await executor
    .select({
      cents: sql<number>`coalesce(sum(${l.amountCents}), 0)::bigint`.mapWith(
        Number,
      ),
    })
    .from(l)
    .where(and(eq(l.id, transactionId), eq(l.kind, 'expense')))
  return row?.cents ?? 0
}

/** Serializes the writes on one account's envelopes. */
export async function lockAccount(accountId: string, tx: Tx) {
  const [account] = await tx
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(eq(accountsTable.id, accountId))
    .for('update')
  if (!account) throw new NotFoundException('Account not found')
}

/** Cents the envelopes hold on an account, all together. */
export async function allocatedOn(accountId: string, executor: Executor) {
  const [row] = await executor
    .select({
      cents: sql<number>`coalesce(sum(${m.amountCents}), 0)::bigint`.mapWith(
        Number,
      ),
    })
    .from(m)
    .where(eq(m.accountId, accountId))
  return row?.cents ?? 0
}

/** Cents held per envelope and account (one account when given). */
export async function holdings(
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

/** An account's split key, biggest share first. */
export async function splitKeyOf(accountId: string, executor: Executor) {
  const k = envelopeSplitKeysTable
  const rows = await executor
    .select({
      envelopeId: k.envelopeId,
      basisPoints: k.basisPoints,
      active: sql<boolean>`${e.archivedAt} is null`,
      name: e.name,
    })
    .from(k)
    .innerJoin(e, eq(e.id, k.envelopeId))
    .where(eq(k.accountId, accountId))
  // Names are under the user's key (#746): sorted here, not in SQL.
  return rows
    .sort(
      (a, b) =>
        b.basisPoints - a.basisPoints ||
        a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }),
    )
    .map((row) => ({
      envelopeId: row.envelopeId,
      basisPoints: row.basisPoints,
      active: row.active,
    }))
}

export async function assertCategories(ids: string[], executor: Executor) {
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

export async function setCategories(
  id: string,
  ids: string[],
  executor: Executor,
) {
  if (ids.length === 0) return
  await executor
    .insert(envelopeCategoriesTable)
    .values(ids.map((categoryId) => ({ envelopeId: id, categoryId })))
}

/** The envelopes of `ids` that exist; refused when one is unknown or archived. */
export async function assertActiveEnvelopes(
  ids: string[],
  executor: Executor,
  message: string,
) {
  if (ids.length === 0) return
  const found = await executor
    .select({ id: e.id, archivedAt: e.archivedAt })
    .from(e)
    .where(inArray(e.id, ids))
  if (found.length !== ids.length || found.some((f) => f.archivedAt)) {
    throw new BadRequestException(message)
  }
}

export async function dismissIn(transactionId: string, executor: Executor) {
  await executor
    .insert(envelopeOfferDismissalsTable)
    .values({ transactionId })
    .onConflictDoNothing()
}

export async function writeEstimate(id: string, dto: SetEstimateDto, tx: Tx) {
  await tx.delete(lines).where(eq(lines.envelopeId, id))
  if (dto.lines.length > 0) {
    await tx.insert(lines).values(
      dto.lines.map((line, position) => ({
        envelopeId: id,
        label: line.label,
        icon: line.icon ?? null,
        amountCents: line.amountCents,
        position,
      })),
    )
  }
  await tx
    .update(e)
    .set({
      estimateMarginBp: dto.lines.length > 0 ? (dto.marginBp ?? null) : null,
    })
    .where(eq(e.id, id))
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

/**
 * An envelope's estimate (#940): its lines, the margin in cents rounded like
 * the database's `round()` (half away from zero), and their total.
 */
export function estimateOf(
  estimateLines: EnvelopeEstimateDto['lines'],
  marginBp: number | null,
): EnvelopeEstimateDto | null {
  if (estimateLines.length === 0) return null
  const sum = estimateLines.reduce((s, line) => s + line.amountCents, 0)
  const marginCents = Math.round((sum * (marginBp ?? 0)) / BASIS_POINTS_FULL)
  return {
    lines: estimateLines,
    marginBp,
    marginCents,
    totalCents: sum + marginCents,
  }
}
