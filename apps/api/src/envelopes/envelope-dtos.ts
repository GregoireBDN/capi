import { and, eq, inArray, sql } from 'drizzle-orm'
import {
  accountsTable,
  envelopeCategoriesTable,
  type SelectEnvelope,
} from '#/database/schema'
import type {
  EnvelopeMonthDto,
  EnvelopePlanDto,
  EnvelopeSummaryDto,
} from './dto/envelope.dto'
import type { Executor } from './envelope-store'
import { m } from './envelope-store'
import {
  estimateFor,
  type LinePayment,
  linePayments,
  storedLines,
} from './estimate'

/** Progress towards the target, from what is held and the due date. */
export type PlanOf = (
  totalCents: number,
  envelope: SelectEnvelope,
) => EnvelopePlanDto

type Parts = Awaited<ReturnType<typeof readParts>>

/** Everything the summaries of `ids` need, read at once. */
function readParts(executor: Executor, ids: string[]) {
  return Promise.all([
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
        cents: sql<number>`(-sum(${m.amountCents}))::bigint`.mapWith(Number),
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
  ])
}

/** Builds one summary from the parts read for all. */
function summarizer(
  [held, paid, categories, accounts, estimateLines]: Parts,
  { payments, planOf }: { payments: LinePayment[]; planOf: PlanOf },
) {
  const accountOrder = new Map(
    [...accounts]
      .sort((a, b) => a.position - b.position)
      .map((a, index) => [a.id, { name: a.name, index }]),
  )
  const orderOf = (accountId: string) => accountOrder.get(accountId)?.index ?? 0
  const paidBy = new Map(paid.map((p) => [p.envelopeId, p.cents]))
  return (envelope: SelectEnvelope): EnvelopeSummaryDto => {
    const own = held
      .filter((h) => h.envelopeId === envelope.id && h.cents !== 0)
      .sort((a, b) => orderOf(a.accountId) - orderOf(b.accountId))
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
      plan: planOf(
        estimate
          ? totalCents + paidCents + estimate.paidOutsideCents
          : totalCents,
        envelope,
      ),
      estimate,
    }
  }
}

/** The summaries of `envelopes`, in their order. */
export async function toDtos(
  executor: Executor,
  envelopes: SelectEnvelope[],
  planOf: PlanOf,
): Promise<EnvelopeSummaryDto[]> {
  if (envelopes.length === 0) return []
  const parts = await readParts(
    executor,
    envelopes.map((envelope) => envelope.id),
  )
  const payments = await linePayments(
    executor,
    parts[4].map((line) => line.id),
  )
  return envelopes.map(summarizer(parts, { payments, planOf }))
}

/** What an envelope held at the end of each month, per account. */
export function historyOf(
  months: string[],
  byMonth: { month: string; accountId: string; amountCents: number }[],
) {
  return months.map((month) => {
    const held = new Map<string, number>()
    for (const row of byMonth) {
      if (row.month > month) continue
      held.set(row.accountId, (held.get(row.accountId) ?? 0) + row.amountCents)
    }
    const accounts = [...held]
      .filter(([, cents]) => cents !== 0)
      .map(([accountId, amountCents]) => ({ accountId, amountCents }))
    return {
      month,
      totalCents: accounts.reduce((sum, a) => sum + a.amountCents, 0),
      accounts,
    }
  })
}

/** One envelope's line in a month: what it paid, by category. */
export function paidItems(
  envelopes: EnvelopeSummaryDto[],
  rows: { envelopeId: string; categoryId: string | null; paidCents: number }[],
): EnvelopeMonthDto['envelopes'] {
  return envelopes
    .map((envelope) => {
      const own = rows.filter((row) => row.envelopeId === envelope.id)
      const categories = new Map<string | null, number>()
      for (const row of own) {
        categories.set(
          row.categoryId,
          (categories.get(row.categoryId) ?? 0) + row.paidCents,
        )
      }
      return {
        envelopeId: envelope.id,
        name: envelope.name,
        icon: envelope.icon,
        color: envelope.color,
        paidCents: own.reduce((s, row) => s + row.paidCents, 0),
        putAsideCents: envelope.putAsideCents,
        leftCents: envelope.totalCents,
        categories: [...categories]
          .map(([categoryId, paidCents]) => ({ categoryId, paidCents }))
          .sort((a, b) => b.paidCents - a.paidCents),
      }
    })
    .sort((a, b) => b.paidCents - a.paidCents)
}

/**
 * What an account's balance lacks to cover its envelopes, never reduced
 * automatically. An overdraft with nothing set aside is no envelope's
 * business (#1531): zero.
 */
export function shortfallCents(
  allocatedCents: number,
  balanceCents: number | null,
): number {
  if (allocatedCents <= 0) return 0
  return Math.max(0, allocatedCents - (balanceCents ?? 0))
}
