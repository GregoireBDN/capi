import { and, asc, eq, inArray, sql } from 'drizzle-orm'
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
import { estimateOf, type Executor, lines, m } from './envelope-store'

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
    executor
      .select({
        id: lines.id,
        envelopeId: lines.envelopeId,
        label: lines.label,
        icon: lines.icon,
        amountCents: lines.amountCents,
      })
      .from(lines)
      .where(inArray(lines.envelopeId, ids))
      .orderBy(asc(lines.position), asc(lines.createdAt), asc(lines.id)),
  ])
}

/** Builds one summary from the parts read for all. */
function summarizer(
  [held, paid, categories, accounts, estimateLines]: Parts,
  planOf: PlanOf,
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
      plan: planOf(totalCents, envelope),
      estimate: estimateOf(
        estimateLines
          .filter((line) => line.envelopeId === envelope.id)
          .map(({ envelopeId: _, ...line }) => line),
        envelope.estimateMarginBp,
      ),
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
  return envelopes.map(summarizer(parts, planOf))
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
