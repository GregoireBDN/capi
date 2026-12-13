import { NotFoundException } from '@nestjs/common'
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm'
import { budgetsTable } from '#/database/schema'
import { monthStart } from '#/common/calendar'
import { budgetColumns, type Executor, toMonth } from './budget-queries'
import type { BudgetDto } from './dto/budget.dto'
import type { UpsertBudgetDto } from './dto/budget-requests.dto'

/**
 * The writes of a budget line, inside the caller's transaction (#973: split
 * out of `budgets.service.ts`).
 */

/** A target to set from `effectiveFrom` on. */
export interface TargetWrite {
  categoryId: string
  effectiveFrom: string
  kind: 'expense' | 'income'
  dto: Pick<UpsertBudgetDto, 'monthlyTargetCents' | 'note' | 'tracked'>
}

/**
 * Upserts that month's row. An omitted note is carried over from the
 * target in effect, and so is an omitted `tracked` flag.
 */
export async function writeTarget(
  tx: Executor,
  { categoryId, effectiveFrom, kind, dto }: TargetWrite,
): Promise<BudgetDto> {
  const start = monthStart(effectiveFrom)
  let note = dto.note
  // Income has no envelope.
  let tracked = kind === 'income' ? false : dto.tracked
  if (note === undefined || tracked === undefined) {
    const [inEffect] = await tx
      .select({ note: budgetsTable.note, tracked: budgetsTable.tracked })
      .from(budgetsTable)
      .where(
        and(
          eq(budgetsTable.categoryId, categoryId),
          lte(budgetsTable.effectiveFrom, start),
        ),
      )
      .orderBy(sql`${budgetsTable.effectiveFrom} desc`)
      .limit(1)
    if (note === undefined) note = inEffect?.note ?? null
    tracked ??= inEffect?.tracked ?? false
  }
  const [row] = await tx
    .insert(budgetsTable)
    .values({
      categoryId,
      effectiveFrom: start,
      monthlyTargetCents: dto.monthlyTargetCents,
      note,
      tracked,
    })
    .onConflictDoUpdate({
      target: [budgetsTable.categoryId, budgetsTable.effectiveFrom],
      set: { monthlyTargetCents: dto.monthlyTargetCents, note, tracked },
    })
    .returning(budgetColumns)
  return {
    id: row.id,
    categoryId: row.categoryId,
    effectiveFrom: toMonth(row.effectiveFrom),
    monthlyTargetCents: row.monthlyTargetCents!,
    note: row.note,
    tracked: row.tracked,
  }
}

/**
 * Deletes the targets planned for `from` or later and ends the one still in
 * effect with a null target at `from`; 404 when the category never had a
 * budget.
 */
export async function endTarget(
  tx: Executor,
  categoryId: string,
  from: string,
): Promise<void> {
  const start = monthStart(from)
  const rows = await tx
    .select(budgetColumns)
    .from(budgetsTable)
    .where(eq(budgetsTable.categoryId, categoryId))
    .orderBy(asc(budgetsTable.effectiveFrom))
  if (rows.length === 0) {
    throw new NotFoundException('No budget for this category')
  }
  const later = rows.filter((row) => row.effectiveFrom >= start)
  if (later.length > 0) {
    await tx.delete(budgetsTable).where(
      inArray(
        budgetsTable.id,
        later.map((row) => row.id),
      ),
    )
  }
  const before = rows.filter((row) => row.effectiveFrom < start).at(-1)
  if (before && before.monthlyTargetCents !== null) {
    await tx.insert(budgetsTable).values({
      categoryId,
      effectiveFrom: start,
      monthlyTargetCents: null,
    })
  }
}
