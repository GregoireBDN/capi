import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, gt, inArray, isNull, lte, ne, or } from 'drizzle-orm'
import { reattach } from '#/database/reattach'
import { releaseCategoryShares } from '#/database/category-share-release'
import { withSettledShares } from '#/owed'
import { currentDedupeKey } from '#/common/encryption/user-text'
import {
  accountsTable,
  importsTable,
  type InsertTransaction,
  recurringItemsTable,
  type SelectImport,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { isKeyedDedupeHash } from '#/imports/dedupe/dedupe'
import type { RuleSet } from '#/categories'
import { ruleChoice } from '#/imports/preview/build-preview'
import {
  type ImportPreviewData,
  PREVIEW_VERSION,
  type PreviewRow,
} from '#/imports/preview/preview.types'
import {
  missingExpected,
  reconcileManualExpenses,
  unmatchedInPeriod,
} from '#/imports/reconcile/manual-match'
import {
  loadManualExpenses,
  type StoredManualExpense,
} from '#/imports/reconcile/manual-match.repository'
import {
  adoptBankRowKey,
  joinExpectedSeries,
  PREPAID_SUGGESTION_MIN_CENTS,
  prepaidSuggestions,
  seriesMerchantKey,
} from '#/recurring'
import type {
  CommitImportDto,
  ExpectedDecisionDto,
} from './dto/commit-import.dto'
import type { Tx } from './import-detail'

/** Rows per `INSERT` on commit (well below the bind-parameter limit). */
const INSERT_CHUNK_SIZE = 500

const OUTDATED = 'This preview is outdated: upload the file again'

type Replaced = Map<number, StoredManualExpense>

/**
 * A pending import, locked: a concurrent commit or undo waits, then sees
 * the result. Refused once committed or when its preview is outdated.
 */
export async function lockPending(tx: Tx, id: string) {
  const [record] = await tx
    .select()
    .from(importsTable)
    .where(eq(importsTable.id, id))
    .for('update')
  if (!record) throw new NotFoundException('Import not found')
  if (record.committedAt) {
    throw new ConflictException('This import was already committed')
  }
  const preview = record.preview
  if (!preview || preview.version !== PREVIEW_VERSION) {
    throw new ConflictException(OUTDATED)
  }
  return { record, preview }
}

/** Entries by row index; rejects out-of-range and repeated indexes. */
export function indexByRow<T extends { rowIndex: number }>(
  entries: T[],
  rowCount: number,
  field: string,
): Map<number, T> {
  const byRow = new Map<number, T>()
  for (const entry of entries) {
    if (entry.rowIndex >= rowCount) {
      throw new BadRequestException(
        `${field}: row ${entry.rowIndex} does not exist`,
      )
    }
    if (byRow.has(entry.rowIndex)) {
      throw new BadRequestException(
        `${field}: row ${entry.rowIndex} is listed twice`,
      )
    }
    byRow.set(entry.rowIndex, entry)
  }
  return byRow
}

/**
 * The rows the preview proposed and the owner kept: `new` rows, and
 * `conflict` rows resolved as `import` (the others are skipped).
 */
export function rowsToWrite(rows: PreviewRow[], dto: CommitImportDto) {
  // A preview made before the user's labels moved under their key holds
  // unkeyed hashes (#747): they would no longer match the stored ones.
  const keyed = currentDedupeKey() !== null
  if (rows.some((row) => isKeyedDedupeHash(row.dedupeHash) !== keyed)) {
    throw new ConflictException(OUTDATED)
  }
  const resolutions = indexByRow(
    dto.conflictResolutions ?? [],
    rows.length,
    'conflictResolutions',
  )
  for (const [rowIndex] of resolutions) {
    if (rows[rowIndex].status !== 'conflict') {
      throw new BadRequestException(
        `conflictResolutions: row ${rowIndex} is not a conflict`,
      )
    }
  }
  const overrides = indexByRow(
    dto.categoryOverrides ?? [],
    rows.length,
    'categoryOverrides',
  )
  const imported = (row: PreviewRow) =>
    row.status === 'new' ||
    (row.status === 'conflict' &&
      resolutions.get(row.index)?.action === 'import')
  return {
    toInsert: rows.filter(imported),
    skipped: rows.filter((row) => row.status === 'conflict' && !imported(row))
      .length,
    overrides: new Map([...overrides].map(([i, o]) => [i, o.categoryId])),
  }
}

/**
 * The rows the owner kept apart from their manual match in the preview
 * (#1019), and the manual transactions they were matched with.
 */
export function unlinked(rows: PreviewRow[], dto: CommitImportDto) {
  const indexes = new Set(dto.unlinkedRows ?? [])
  const manualIds = new Set<string>()
  for (const index of indexes) {
    const row = rows[index]
    if (!row) {
      throw new BadRequestException(`unlinkedRows: row ${index} does not exist`)
    }
    if (row.manualMatch) manualIds.add(row.manualMatch.id)
  }
  return { indexes, manualIds }
}

/**
 * The rows kept apart lose what their match gave them: the ordered rules
 * file them again (`ruleChoice`), as if no manual transaction had been there.
 */
export function refileUnlinked(
  rows: PreviewRow[],
  apart: ReturnType<typeof unlinked>,
  { accountId, ruleSet }: { accountId: string; ruleSet: RuleSet },
): PreviewRow[] {
  return rows.map((row) =>
    apart.indexes.has(row.index) && row.manualMatch
      ? {
          ...row,
          ...ruleChoice(accountId, row, ruleSet),
          manualMatch: null,
        }
      : row,
  )
}

/**
 * The rows to write (`rowsToWrite`), the ones the owner kept apart from
 * their manual match filed again by the rules (#1019), and the manual
 * transactions they replace (`reconcileManual`).
 */
export async function rowsForCommit(
  tx: Tx,
  {
    record,
    preview,
    dto,
  }: { record: SelectImport; preview: ImportPreviewData; dto: CommitImportDto },
  rules: { loadRuleSet(): Promise<RuleSet> },
) {
  const written = rowsToWrite(preview.rows, dto)
  const apart = unlinked(preview.rows, dto)
  const toInsert =
    apart.indexes.size === 0
      ? written.toInsert
      : refileUnlinked(written.toInsert, apart, {
          accountId: record.accountId,
          ruleSet: await rules.loadRuleSet(),
        })
  const reconciled = await reconcileManual(tx, record, {
    toInsert,
    unlinked: apart,
  })
  return { ...written, toInsert, ...reconciled }
}

/**
 * The manual expenses of the period, locked, and the ones a `new` row
 * replaces (matched again against their current state), apart from the
 * matches the owner undid.
 */
export async function reconcileManual(
  tx: Tx,
  record: SelectImport,
  {
    toInsert,
    unlinked: apart,
  }: { toInsert: PreviewRow[]; unlinked: ReturnType<typeof unlinked> },
) {
  const manual =
    record.periodStart && record.periodEnd
      ? await loadManualExpenses(
          tx,
          record.accountId,
          record.periodStart,
          record.periodEnd,
          { lock: true },
        )
      : []
  const manualById = new Map(manual.map((m) => [m.id, m]))
  const matches = reconcileManualExpenses(
    toInsert.map((row) =>
      row.status === 'new' && !apart.indexes.has(row.index)
        ? {
            ...row,
            // The key of its recurring series (#773).
            merchantKey: seriesMerchantKey(row.rawLabel, row.amountCents),
          }
        : null,
    ),
    manual,
    { excluded: apart.manualIds },
  )
  const replaced: Replaced = new Map()
  toInsert.forEach((row, k) => {
    const match = matches[k]
    if (match) replaced.set(row.index, manualById.get(match.id)!)
  })
  return { manual, replaced }
}

/**
 * The split of a manual transaction moves to its bank row (same amount, so
 * the parts still sum to it); an expected charge billed at another price
 * (#661) loses its split. What hangs on it follows too.
 */
async function moveAbsorbed(
  tx: Tx,
  rowId: string,
  { absorbed, bank }: { absorbed: StoredManualExpense; bank?: PreviewRow },
) {
  const manualId = absorbed.id
  if (bank?.amountCents === absorbed.amountCents) {
    await tx
      .update(transactionSplitsTable)
      .set({ transactionId: rowId })
      .where(eq(transactionSplitsTable.transactionId, manualId))
  }
  // Its category's shares are made again when the row is not alike (#1879).
  await releaseCategoryShares(tx, [manualId], { unlessLike: rowId })
  // What hangs on it follows (owed, envelopes, estimate lines).
  await reattach(tx, manualId, rowId)
  const expected = absorbed.expected
  if (!expected || !bank) return
  const { rawLabel, amountCents } = bank
  // A subscription added by hand takes its first bank row's merchant
  // (#914), so its next rows are its charges.
  if (expected.byAmount) {
    await adoptBankRowKey(tx, expected.recurringItemId, rawLabel, amountCents)
  }
  // A row worded otherwise than the subscription is still its charge (#1522).
  await joinExpectedSeries(tx, expected.recurringItemId, {
    id: rowId,
    rawLabel,
    amountCents,
  })
}

/**
 * Inserts the rows by chunks; rows stored by another import since the
 * preview are left out (`ON CONFLICT DO NOTHING` on the dedupe hash).
 */
export async function insertRows(
  tx: Tx,
  values: InsertTransaction[],
  { toInsert, replaced }: { toInsert: PreviewRow[]; replaced: Replaced },
) {
  // Bank row (by dedupe hash) replacing each manual transaction.
  const replacing = new Map<string, StoredManualExpense>()
  for (const row of toInsert) {
    const manualRow = replaced.get(row.index)
    if (manualRow) replacing.set(row.dedupeHash, manualRow)
  }
  const insertedIds: string[] = []
  for (let start = 0; start < values.length; start += INSERT_CHUNK_SIZE) {
    const written = await tx
      .insert(transactionsTable)
      .values(values.slice(start, start + INSERT_CHUNK_SIZE))
      .onConflictDoNothing({
        target: [transactionsTable.accountId, transactionsTable.dedupeHash],
      })
      .returning({
        id: transactionsTable.id,
        dedupeHash: transactionsTable.dedupeHash,
      })
    insertedIds.push(...written.map((row) => row.id))
    for (const row of written) {
      const absorbed = replacing.get(row.dedupeHash)
      if (absorbed === undefined) continue
      const bank = toInsert.find((r) => r.dedupeHash === row.dedupeHash)
      await moveAbsorbed(tx, row.id, { absorbed, bank })
    }
  }
  return insertedIds
}

/** Cancelled from the occurrence's day (« Résilier »), unless an earlier
 * end date stands; only a confirmed item has one. */
async function endExpected(
  tx: Tx,
  expected: { recurringItemId: string; on: string },
) {
  await tx
    .update(recurringItemsTable)
    .set({ endedOn: expected.on })
    .where(
      and(
        eq(recurringItemsTable.id, expected.recurringItemId),
        eq(recurringItemsTable.status, 'confirmed'),
        or(
          isNull(recurringItemsTable.endedOn),
          gt(recurringItemsTable.endedOn, expected.on),
        ),
      ),
    )
}

async function flagForReview(tx: Tx, ids: string[]) {
  if (ids.length === 0) return
  await tx
    .update(transactionsTable)
    .set({ needsReview: true })
    .where(inArray(transactionsTable.id, ids))
}

/**
 * Expected charges with no bank row (#661): the owner's decision. Kept ones
 * are flagged; ended or dropped ones go with the replaced expenses.
 */
async function decideMissing(
  tx: Tx,
  {
    start,
    end,
    manual,
  }: { start: string; end: string; manual: StoredManualExpense[] },
  {
    replacedIds,
    decisions,
  }: { replacedIds: Set<string>; decisions: readonly ExpectedDecisionDto[] },
) {
  const missing = missingExpected(manual, replacedIds, start, end)
  const actions = new Map(decisions.map((d) => [d.transactionId, d.action]))
  // One carrying a share already repaid (an expected income, #967) is
  // kept: never removed implicitly (#438).
  const settled = await withSettledShares(
    tx,
    missing
      .filter((m) => (actions.get(m.id) ?? 'keep') !== 'keep')
      .map((m) => m.id),
  )
  const flagged: string[] = []
  for (const m of missing) {
    const action = actions.get(m.id) ?? 'keep'
    if (action === 'end') await endExpected(tx, m.expected!)
    if (action === 'keep' || settled.has(m.id)) {
      flagged.push(m.id)
      continue
    }
    replacedIds.add(m.id)
  }
  await flagForReview(tx, flagged)
}

/**
 * Deletes the manual expenses replaced by bank rows and flags for review
 * the ones of the period left unmatched (`unmatchedInPeriod`).
 */
export async function settleManualExpenses(
  tx: Tx,
  { record, manual }: { record: SelectImport; manual: StoredManualExpense[] },
  {
    replaced,
    decisions,
  }: { replaced: Replaced; decisions: readonly ExpectedDecisionDto[] },
): Promise<void> {
  const replacedIds = new Set([...replaced.values()].map((m) => m.id))
  const start = record.periodStart
  const end = record.periodEnd
  if (start && end) {
    await decideMissing(tx, { start, end, manual }, { replacedIds, decisions })
  }
  if (replacedIds.size > 0) {
    await tx
      .delete(transactionsTable)
      .where(
        and(
          inArray(transactionsTable.id, [...replacedIds]),
          eq(transactionsTable.manual, true),
        ),
      )
  }
  if (!start || !end) return
  const unmatched = unmatchedInPeriod(manual, replacedIds, start, end)
  await flagForReview(
    tx,
    unmatched.map((m) => m.id),
  )
}

/**
 * Flags for review the new large debits whose merchant was charged once
 * about a year before (#439): a yearly fee's second charge, offered as
 * « Payé chaque année ? » in the review queue.
 */
export async function flagYearlyFees(
  tx: Tx,
  insertedIds: string[],
): Promise<void> {
  if (insertedIds.length === 0) return
  const rows = await tx
    .select({
      id: transactionsTable.id,
      accountId: transactionsTable.accountId,
      bookingDate: transactionsTable.bookingDate,
      amountCents: transactionsTable.amountCents,
      rawLabel: transactionsTable.rawLabel,
      kind: transactionsTable.kind,
      prepaidItemId: transactionsTable.prepaidItemId,
    })
    .from(transactionsTable)
    .where(
      and(
        inArray(transactionsTable.id, insertedIds),
        eq(transactionsTable.kind, 'expense'),
        lte(transactionsTable.amountCents, -PREPAID_SUGGESTION_MIN_CENTS),
      ),
    )
  const suggestions = await prepaidSuggestions(tx, rows)
  const renewals = [...suggestions]
    .filter(([, suggestion]) => suggestion.kind === 'renewal')
    .map(([id]) => id)
  await flagForReview(tx, renewals)
}

/**
 * The account now owns the statement number (#793): taken from any other
 * account of the user first (an account closed and its number moved, or a
 * first PDF filed in the wrong account and undone).
 */
export async function learnStatementNumber(
  tx: Tx,
  accountId: string,
  hash: string,
): Promise<void> {
  await tx
    .update(accountsTable)
    .set({ statementNumberHash: null })
    .where(
      and(
        eq(accountsTable.statementNumberHash, hash),
        ne(accountsTable.id, accountId),
      ),
    )
  await tx
    .update(accountsTable)
    .set({ statementNumberHash: hash })
    .where(eq(accountsTable.id, accountId))
}
