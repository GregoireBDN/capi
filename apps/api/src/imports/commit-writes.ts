import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, gt, inArray, isNull, lte, ne, or } from 'drizzle-orm'
import { withSettledShares } from '#/owed'
import { currentDedupeKey } from '#/common/encryption/user-text'
import { reattachFuel } from '#/database/reattach-fuel'
import {
  accountsTable,
  importsTable,
  type InsertTransaction,
  recurringItemsTable,
  type SelectImport,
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
  presentExpected,
  reconcileManualExpenses,
  maybeDeclined,
  unmatchedInPeriod,
} from '#/imports/reconcile/manual-match'
import {
  loadManualExpenses,
  type StoredManualExpense,
} from '#/imports/reconcile/manual-match.repository'
import {
  moveAbsorbed,
  PREPAID_SUGGESTION_MIN_CENTS,
  prepaidSuggestions,
  seriesMerchantKey,
} from '#/recurring'
import type {
  CommitImportDto,
  DeclinedDecisionDto,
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
    inFile: preview.rows,
    toInsert,
    unlinked: apart,
  })
  return { ...written, toInsert, ...reconciled }
}

const matchable = (row: PreviewRow) => ({
  ...row,
  // The key of its recurring series (#773).
  merchantKey: seriesMerchantKey(row.rawLabel, row.amountCents),
})

/**
 * The manual expenses of the period, locked, and the ones a `new` row
 * replaces (matched again against their current state), apart from the
 * matches the owner undid.
 */
export async function reconcileManual(
  tx: Tx,
  record: SelectImport,
  {
    inFile,
    toInsert,
    unlinked: apart,
  }: {
    inFile: readonly PreviewRow[]
    toInsert: PreviewRow[]
    unlinked: ReturnType<typeof unlinked>
  },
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
  const rows = toInsert.map((row) =>
    row.status === 'new' && !apart.indexes.has(row.index)
      ? matchable(row)
      : null,
  )
  const matches = reconcileManualExpenses(rows, manual, {
    excluded: apart.manualIds,
  })
  const replaced: Replaced = new Map()
  toInsert.forEach((row, k) => {
    const match = matches[k]
    if (match) replaced.set(row.index, manualById.get(match.id)!)
  })
  return {
    manual,
    replaced,
    present: presentExpected(inFile.map(matchable), manual, apart.manualIds),
  }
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
  const absorbing: {
    id: string
    absorbed: StoredManualExpense
    bank: PreviewRow
  }[] = []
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
      const bank = toInsert.find((r) => r.dedupeHash === row.dedupeHash)!
      absorbing.push({ id: row.id, absorbed, bank })
    }
  }
  // Together, before each row's own moves: see `reattachFuel`.
  await reattachFuel(
    tx,
    absorbing.map(({ id, absorbed }) => ({ fromId: absorbed.id, toId: id })),
  )
  for (const { id, absorbed, bank } of absorbing) {
    await moveAbsorbed(tx, absorbed, { ...bank, id })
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
    .where(
      and(
        inArray(transactionsTable.id, ids),
        eq(transactionsTable.needsReview, false),
      ),
    )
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
    present,
    decisions,
  }: {
    replacedIds: Set<string>
    present: ReadonlySet<string>
    decisions: readonly ExpectedDecisionDto[]
  },
) {
  const missing = missingExpected(
    manual,
    new Set([...replacedIds, ...present]),
    start,
    end,
  )
  const actions = new Map(decisions.map((d) => [d.transactionId, d.action]))
  // One carrying a share already repaid (an expected income, #967) is
  // kept: never removed implicitly (#438).
  const settled = await withSettledShares(
    tx,
    missing
      .filter((m) => (actions.get(m.id) ?? 'keep') !== 'keep')
      .map((m) => m.id),
  )
  // In the statement, yet replaced by no row: kept, merged by hand.
  const flagged = manual
    .filter((m) => present.has(m.id) && !replacedIds.has(m.id))
    .map((m) => m.id)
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
 * Captured payments the statement lacks, maybe declined (#1865): kept for
 * good or deleted as the owner answered, else asked about in « À
 * confirmer ». One carrying a share already repaid is never deleted here
 * (#438): the question stays.
 */
async function decideDeclined(
  tx: Tx,
  ids: readonly string[],
  decisions: readonly DeclinedDecisionDto[],
) {
  const actions = new Map(decisions.map((d) => [d.transactionId, d.action]))
  const asked = ids.filter((id) => actions.get(id) === 'delete')
  const settled = await withSettledShares(tx, asked)
  const deleted = asked.filter((id) => !settled.has(id))
  const kept = ids.filter((id) => actions.get(id) === 'keep')
  const answered = new Set([...deleted, ...kept])
  const waiting = ids.filter((id) => !answered.has(id))
  const t = transactionsTable
  if (kept.length > 0) {
    await tx.update(t).set({ declinedDoubt: 'kept' }).where(inArray(t.id, kept))
  }
  if (waiting.length > 0) {
    // One already marked as paid again keeps its reason.
    await tx
      .update(t)
      .set({ declinedDoubt: 'not_at_bank' })
      .where(and(inArray(t.id, waiting), isNull(t.declinedDoubt)))
  }
  if (deleted.length > 0) {
    await tx.delete(t).where(and(inArray(t.id, deleted), eq(t.manual, true)))
  }
}

/**
 * Deletes the manual expenses replaced by bank rows and flags for review
 * the ones of the period left unmatched (`unmatchedInPeriod`), or asks
 * whether a captured one was declined (#1865); one kept is left alone.
 */
export async function settleManualExpenses(
  tx: Tx,
  { record, manual }: { record: SelectImport; manual: StoredManualExpense[] },
  {
    replaced,
    present,
    answers,
  }: {
    replaced: Replaced
    present: ReadonlySet<string>
    answers: Pick<CommitImportDto, 'expectedDecisions' | 'declinedDecisions'>
  },
): Promise<void> {
  const replacedIds = new Set([...replaced.values()].map((m) => m.id))
  const start = record.periodStart
  const end = record.periodEnd
  if (start && end) {
    await decideMissing(
      tx,
      { start, end, manual },
      { replacedIds, present, decisions: answers.expectedDecisions ?? [] },
    )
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
  const doubted = unmatched.filter(maybeDeclined).map((m) => m.id)
  await decideDeclined(tx, doubted, answers.declinedDecisions ?? [])
  await flagForReview(
    tx,
    unmatched
      .filter((m) => !maybeDeclined(m) && m.captured?.doubt !== 'kept')
      .map((m) => m.id),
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
