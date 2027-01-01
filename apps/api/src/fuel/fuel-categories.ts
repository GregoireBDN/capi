import { BadRequestException, ConflictException } from '@nestjs/common'
import { inArray } from 'drizzle-orm'
import { categoriesTable, categorySharesTable } from '#/database/schema'
import type { DatabaseService } from '#/database/database.service'

type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0]

/** Expense categories, none of them shared on its own already (#1879). */
export async function checkFuelCategories(
  tx: Tx,
  ids: string[],
): Promise<void> {
  const rows = await tx
    .select({ id: categoriesTable.id, kind: categoriesTable.kind })
    .from(categoriesTable)
    .where(inArray(categoriesTable.id, ids))
  if (rows.length !== ids.length || rows.some((r) => r.kind !== 'expense')) {
    throw new BadRequestException('categoryIds must be expense categories')
  }
  const [shared] = await tx
    .select({ id: categorySharesTable.id })
    .from(categorySharesTable)
    .where(inArray(categorySharesTable.categoryId, ids))
    .limit(1)
  if (shared) {
    throw new ConflictException('A category is already shared on its own')
  }
}
