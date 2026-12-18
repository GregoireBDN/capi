import { and, asc, desc, eq, lte, sql } from 'drizzle-orm'
import {
  sharedBudgetCategoriesTable,
  sharedBudgetLinesTable,
  sharedBudgetMonthsTable,
  sharedBudgetSpendingTable,
  sharedBudgetTargetsTable,
} from '#/database/schema'
import { monthEnd, monthStart, monthOf } from '#/common/calendar'
import {
  comparedThrough,
  type LineFigures,
  lineFigures,
  type MemberMonth,
  type SpendingRow,
} from './shared-budget-math'
import type { SharedBudgetMonthDto } from './shared-budgets.dto'
import type { Executor, Side } from './shared-side'

type MonthDto = SharedBudgetMonthDto
type LineDto = MonthDto['lines'][number]

/** Everything a month of the budget reads: lines, targets, both members. */
export async function loadMonth(executor: Executor, side: Side, month: string) {
  const budgetId = side.budget.id
  const start = monthStart(month)
  const [lines, targets, months, spending, mapped] = await Promise.all([
    executor
      .select()
      .from(sharedBudgetLinesTable)
      .where(eq(sharedBudgetLinesTable.budgetId, budgetId))
      .orderBy(asc(sharedBudgetLinesTable.position)),
    executor
      .select({
        lineId: sharedBudgetTargetsTable.lineId,
        effectiveFrom: sharedBudgetTargetsTable.effectiveFrom,
        targetCents: sharedBudgetTargetsTable.monthlyTargetCents,
      })
      .from(sharedBudgetTargetsTable)
      .where(
        and(
          eq(sharedBudgetTargetsTable.budgetId, budgetId),
          lte(sharedBudgetTargetsTable.effectiveFrom, start),
        ),
      )
      .orderBy(desc(sharedBudgetTargetsTable.effectiveFrom)),
    executor
      .select()
      .from(sharedBudgetMonthsTable)
      .where(
        and(
          eq(sharedBudgetMonthsTable.budgetId, budgetId),
          eq(sharedBudgetMonthsTable.month, start),
        ),
      ),
    executor
      .select({
        memberUserId: sharedBudgetMonthsTable.memberUserId,
        lineId: sharedBudgetSpendingTable.lineId,
        bookedOn: sharedBudgetSpendingTable.bookedOn,
        amountCents: sharedBudgetSpendingTable.amountCents,
        labelled: sql<boolean>`${sharedBudgetSpendingTable.label} is not null`,
      })
      .from(sharedBudgetSpendingTable)
      .innerJoin(
        sharedBudgetMonthsTable,
        eq(sharedBudgetMonthsTable.id, sharedBudgetSpendingTable.monthId),
      )
      .where(
        and(
          eq(sharedBudgetSpendingTable.budgetId, budgetId),
          eq(sharedBudgetMonthsTable.month, start),
        ),
      ),
    executor
      .select()
      .from(sharedBudgetCategoriesTable)
      .where(
        and(
          eq(sharedBudgetCategoriesTable.budgetId, budgetId),
          eq(sharedBudgetCategoriesTable.userId, side.me),
        ),
      ),
  ])
  return { lines, targets, months, spending, mapped }
}

type MonthRows = Awaited<ReturnType<typeof loadMonth>>
type MonthRow = MonthRows['months'][number]
type Target = MonthRows['targets'][number]

/** The latest target on or before the month; a null one ends the line. */
function latestTargets(targets: readonly Target[]): Map<string, Target> {
  const targetOf = new Map<string, Target>()
  for (const row of targets) {
    if (!targetOf.has(row.lineId)) targetOf.set(row.lineId, row)
  }
  return targetOf
}

/** Each member's month and spending rows, as `me` and `partner`. */
function members(side: Side, rows: MonthRows) {
  // The other member: whoever wrote a month that is not the user's.
  const partnerId =
    side.partner ??
    rows.months.find((m) => m.memberUserId !== side.me)?.memberUserId ??
    null
  const spending: SpendingRow[] = rows.spending
    .filter((s) => s.memberUserId === side.me || s.memberUserId === partnerId)
    .map((s) => ({
      member: s.memberUserId === side.me ? 'me' : 'partner',
      lineId: s.lineId,
      bookedOn: s.bookedOn,
      amountCents: s.amountCents,
    }))
  const monthOf = (userId: string | null) =>
    userId === null
      ? undefined
      : rows.months.find((m) => m.memberUserId === userId)
  const partnerLabelled = new Set(
    rows.spending
      .filter((s) => s.memberUserId === partnerId && s.labelled)
      .map((s) => s.lineId),
  )
  return {
    spending,
    mine: monthOf(side.me),
    partner: monthOf(partnerId),
    partnerLabelled,
  }
}

const asMember = (m: MonthRow | undefined): MemberMonth | null =>
  m
    ? { status: m.status as MemberMonth['status'], dataUntil: m.dataUntil }
    : null

/** One member's header figures. */
function memberDto(
  member: 'me' | 'partner',
  name: string,
  { month, spending }: { month: MonthRow | undefined; spending: SpendingRow[] },
): MonthDto['members'][number] {
  return {
    member,
    name,
    status: (month?.status as MemberMonth['status']) ?? null,
    dataUntil: month?.dataUntil ?? null,
    syncedAt: month?.syncedAt ?? null,
    spentCents: spending
      .filter((r) => r.member === member)
      .reduce((t, r) => t + r.amountCents, 0),
  }
}

/** One line of the month with the user's own mapping. */
function lineDto(
  line: MonthRows['lines'][number],
  f: LineFigures,
  context: {
    target: Target
    mapped: MonthRows['mapped']
    partnerLabelled: Set<string>
  },
): LineDto {
  const mine = context.mapped.filter((m) => m.lineId === line.id)
  return {
    id: line.id,
    name: line.name,
    icon: line.icon as LineDto['icon'],
    color: line.color,
    targetCents: f.targetCents,
    effectiveFrom: monthOf(context.target.effectiveFrom),
    meCents: f.meCents,
    partnerCents: f.partnerCents,
    spentCents: f.spentCents,
    remainingCents: f.targetCents - f.spentCents,
    comparedCents: f.comparedCents,
    paceCents: f.paceCents,
    status: f.status,
    categoryIds: mine.map((m) => m.categoryId),
    shareDetail: mine.some((m) => m.shareDetail),
    partnerShares: context.partnerLabelled.has(line.id),
  }
}

/** The month page from its rows and the other member's name. */
export function monthDto(
  side: Side,
  { month, partnerName }: { month: string; partnerName: string },
  rows: MonthRows,
): MonthDto {
  const targetOf = latestTargets(rows.targets)
  const active = rows.lines.filter(
    (l) => targetOf.get(l.id)?.targetCents != null,
  )
  const seen = members(side, rows)
  const through = comparedThrough([asMember(seen.mine), asMember(seen.partner)])
  const figures = lineFigures(
    active.map((l) => ({
      lineId: l.id,
      targetCents: targetOf.get(l.id)!.targetCents!,
    })),
    seen.spending,
    through,
    Number(monthEnd(month).slice(8, 10)),
  )
  const totals = figures.reduce(
    (acc, f) => ({
      targetCents: acc.targetCents + f.targetCents,
      spentCents: acc.spentCents + f.spentCents,
    }),
    { targetCents: 0, spentCents: 0 },
  )
  return {
    id: side.budget.id,
    month,
    partnerName,
    state: side.state,
    members: [
      memberDto('me', 'Vous', { month: seen.mine, spending: seen.spending }),
      memberDto('partner', partnerName, {
        month: seen.partner,
        spending: seen.spending,
      }),
    ],
    comparedThrough: through,
    lines: active.map((line, index) =>
      lineDto(line, figures[index], {
        target: targetOf.get(line.id)!,
        mapped: rows.mapped,
        partnerLabelled: seen.partnerLabelled,
      }),
    ),
    totals: {
      ...totals,
      remainingCents: totals.targetCents - totals.spentCents,
      overCount: figures.filter((f) => f.status === 'over').length,
      warningCount: figures.filter((f) => f.status === 'warning').length,
    },
  }
}
