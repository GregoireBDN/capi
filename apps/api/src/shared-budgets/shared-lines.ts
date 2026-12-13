import { NotFoundException } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { monthStart } from '#/common/calendar'
import {
  sharedBudgetLinesTable,
  sharedBudgetTargetsTable,
} from '#/database/schema'
import type { Executor } from './shared-side'

/** A line of a budget by id; 404 when row-level security hides it. */
export async function findLine(executor: Executor, lineId: string) {
  const [line] = await executor
    .select({
      id: sharedBudgetLinesTable.id,
      budgetId: sharedBudgetLinesTable.budgetId,
    })
    .from(sharedBudgetLinesTable)
    .where(eq(sharedBudgetLinesTable.id, lineId))
  if (!line) throw new NotFoundException('Shared line not found')
  return line
}

/** Sets (or ends, with null) a line's target from a month on. */
export async function setTarget(
  executor: Executor,
  line: { id: string; budgetId: string },
  { month, targetCents }: { month: string; targetCents: number | null },
) {
  await executor
    .insert(sharedBudgetTargetsTable)
    .values({
      budgetId: line.budgetId,
      lineId: line.id,
      effectiveFrom: monthStart(month),
      monthlyTargetCents: targetCents,
    })
    .onConflictDoUpdate({
      target: [
        sharedBudgetTargetsTable.lineId,
        sharedBudgetTargetsTable.effectiveFrom,
      ],
      set: { monthlyTargetCents: targetCents },
    })
}
