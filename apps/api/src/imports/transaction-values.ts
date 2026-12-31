import { BadRequestException } from '@nestjs/common'
import { inArray } from 'drizzle-orm'
import { defaultKind } from '#/categories'
import {
  categoriesTable,
  categorizationRulesTable,
  type InsertTransaction,
  type SelectImport,
} from '#/database/schema'
import type { PreviewRow } from '#/imports/preview/preview.types'
import {
  noteFromManual,
  type StoredManualExpense,
} from '#/imports/reconcile/manual-match.repository'
import type { Tx } from './import-detail'

/** What the rows are written with: chosen categories, replaced expenses. */
export interface RowChoices {
  overrides: Map<number, string>
  replaced: Map<number, StoredManualExpense>
}

type Refs = Awaited<ReturnType<typeof loadRefs>>
type Base = ReturnType<typeof baseOf>

/** The kinds of the categories and the destinations of the rules named. */
async function loadRefs(
  tx: Tx,
  rows: PreviewRow[],
  overrides: RowChoices['overrides'],
) {
  const categoryIds = new Set<string>(overrides.values())
  const ruleIds = new Set<string>()
  for (const row of rows) {
    if (row.categoryId) categoryIds.add(row.categoryId)
    if (row.ruleId) ruleIds.add(row.ruleId)
  }
  const [categories, rules] = await Promise.all([
    categoryIds.size > 0
      ? tx
          .select({ id: categoriesTable.id, kind: categoriesTable.kind })
          .from(categoriesTable)
          .where(inArray(categoriesTable.id, [...categoryIds]))
      : [],
    ruleIds.size > 0
      ? tx
          .select({
            id: categorizationRulesTable.id,
            counterpartAccountId: categorizationRulesTable.counterpartAccountId,
          })
          .from(categorizationRulesTable)
          .where(inArray(categorizationRulesTable.id, [...ruleIds]))
      : [],
  ])
  return {
    kinds: new Map(categories.map((c) => [c.id, c.kind])),
    rules: new Map(rules.map((r) => [r.id, r.counterpartAccountId])),
  }
}

/** What a replaced manual expense leaves on its bank row. */
function absorbedFields(manual: StoredManualExpense, row: PreviewRow) {
  const captured = manual.captured
  return {
    note: noteFromManual(manual),
    isOneOff: manual.isOneOff,
    sharingByHand: manual.sharingByHand,
    absorbedManual: {
      bookingDate: manual.bookingDate,
      rawLabel: manual.rawLabel,
      note: manual.note,
      ...(manual.expected
        ? {
            expected: {
              recurringItemId: manual.expected.recurringItemId,
              on: manual.expected.on,
              amountCents: manual.amountCents,
            },
          }
        : {}),
      ...(captured
        ? {
            capture: {
              ...captured,
              ...(manual.amountCents !== row.amountCents
                ? { amountCents: manual.amountCents }
                : {}),
            },
          }
        : {}),
    },
  }
}

function baseOf(
  record: SelectImport,
  row: PreviewRow,
  manual?: StoredManualExpense,
) {
  return {
    accountId: record.accountId,
    importId: record.id,
    bookingDate: row.bookingDate,
    valueDate: row.valueDate,
    amountCents: row.amountCents,
    balanceAfterCents: row.balanceAfterCents,
    rawLabel: row.rawLabel,
    merchant: row.merchant,
    dedupeHash: row.dedupeHash,
    ...(manual ? absorbedFields(manual, row) : {}),
  }
}

/** A row the rules categorized, or none when its category is gone. */
function ruledValue(
  base: Base,
  row: PreviewRow,
  { kinds, rules }: Refs,
): InsertTransaction {
  if (row.categoryId && !kinds.has(row.categoryId)) {
    return {
      ...base,
      categoryId: null,
      ruleId: null,
      kind: defaultKind(row.amountCents),
      needsReview: true,
    }
  }
  const ruleId = row.ruleId && rules.has(row.ruleId) ? row.ruleId : null
  // A rule's destination account, on a transfer to another account.
  const counterpart = ruleId ? rules.get(ruleId) : null
  return {
    ...base,
    categoryId: row.categoryId,
    ruleId,
    kind: row.kind,
    needsReview: row.needsReview,
    counterpartAccountId:
      row.kind === 'transfer' && counterpart && counterpart !== base.accountId
        ? counterpart
        : null,
  }
}

/** A row replacing a manual expense takes its current category and kind. */
function manualValue(
  base: Base,
  manual: StoredManualExpense,
): InsertTransaction {
  // The category is a foreign key: it exists, or was deleted and is null.
  return {
    ...base,
    categoryId: manual.categoryId,
    ruleId: null,
    kind: manual.kind,
    needsReview: manual.categoryId === null,
    counterpartAccountId:
      manual.kind === 'transfer' ? manual.counterpartAccountId : null,
  }
}

/**
 * Transactions to insert. A row replacing a manual expense takes its
 * category, kind, note, one-off and sharing flags. A category chosen in the preview
 * replaces the proposed one and clears the review flag. A category or rule
 * deleted since the preview is dropped (the row goes back to the review
 * queue) rather than failing the commit on its foreign key.
 */
export async function transactionValues(
  tx: Tx,
  record: SelectImport,
  { rows, overrides, replaced }: RowChoices & { rows: PreviewRow[] },
): Promise<InsertTransaction[]> {
  const refs = await loadRefs(tx, rows, overrides)
  for (const categoryId of new Set(overrides.values())) {
    if (!refs.kinds.has(categoryId)) {
      throw new BadRequestException(
        'categoryOverrides: categoryId does not match any category',
      )
    }
  }
  return rows.map((row) => {
    const manual = replaced.get(row.index)
    const base = baseOf(record, row, manual)
    const override = overrides.get(row.index)
    if (override) {
      return {
        ...base,
        categoryId: override,
        ruleId: null,
        kind: refs.kinds.get(override)!,
        needsReview: false,
      }
    }
    return manual ? manualValue(base, manual) : ruledValue(base, row, refs)
  })
}
