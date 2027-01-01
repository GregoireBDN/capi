import { and, desc, eq, isNotNull, ne } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { ParseIssue } from '#/common/files/parse-issue'
import * as schema from '#/database/schema'
import {
  accountsTable,
  importProfilesTable,
  importsTable,
  type SelectImport,
} from '#/database/schema'
import type {
  ImportPreviewData,
  ManualExpenseSummary,
} from '#/imports/preview/preview.types'
import { undoImpact } from '#/imports/undo/import-undo'
import type { ImportDetailDto, ImportSummaryDto } from './dto/import.dto'
import type { ManualExpenseMatchDto } from './dto/manual-match.dto'
import { rowGuesses } from './row-guesses'

export type Db = PostgresJsDatabase<typeof schema>
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
export type Executor = Db | Tx

/** Import row without the (large) preview column. */
export type ImportRecord = Omit<SelectImport, 'preview'>

export function toSummary(
  record: ImportRecord,
  accountName: string,
  profileName: string | null,
): ImportSummaryDto {
  return {
    id: record.id,
    accountId: record.accountId,
    accountName,
    source: record.source,
    profileId: record.profileId,
    profileName,
    fileName: record.fileName,
    status: record.committedAt ? 'committed' : 'pending',
    periodStart: record.periodStart,
    periodEnd: record.periodEnd,
    counts: {
      rows: record.rowCount,
      new: record.newCount,
      duplicates: record.duplicateCount,
      conflicts: record.conflictCount,
      issues: record.issueCount,
      inserted: record.insertedCount,
      skipped: record.skippedCount,
    },
    createdAt: record.createdAt,
    committedAt: record.committedAt,
  }
}

/** An issue with its optional parts as nulls (previews made before #433). */
function issueDto(issue: ParseIssue) {
  return {
    lineNumber: issue.lineNumber,
    message: issue.message,
    cells: issue.cells ?? null,
    draft: issue.draft ?? null,
  }
}

export async function accountName(executor: Executor, accountId: string) {
  const [account] = await executor
    .select({ name: accountsTable.name })
    .from(accountsTable)
    .where(eq(accountsTable.id, accountId))
  return account.name
}

/** The same file committed before on the account, latest first. */
async function previousImport(executor: Executor, record: SelectImport) {
  const [previous] = await executor
    .select({ id: importsTable.id, committedAt: importsTable.committedAt })
    .from(importsTable)
    .where(
      and(
        eq(importsTable.accountId, record.accountId),
        eq(importsTable.fileHash, record.fileHash),
        isNotNull(importsTable.committedAt),
        ne(importsTable.id, record.id),
      ),
    )
    .orderBy(desc(importsTable.committedAt))
    .limit(1)
  return previous?.committedAt
    ? { importId: previous.id, committedAt: previous.committedAt }
    : null
}

async function profileName(executor: Executor, profileId: string | null) {
  if (!profileId) return null
  const [profile] = await executor
    .select({ name: importProfilesTable.name })
    .from(importProfilesTable)
    .where(eq(importProfilesTable.id, profileId))
  return profile?.name ?? null
}

/** The pending preview as the API shows it (no dedupe hash). */
async function previewDto(
  executor: Executor,
  accountId: string,
  preview: ImportPreviewData,
): Promise<ImportDetailDto['preview']> {
  const guesses = await rowGuesses(executor, { accountId, preview })
  return {
    previousBalanceCents: preview.previousBalanceCents,
    continuity: preview.continuity,
    issues: preview.issues.map(issueDto),
    ignoredColumns: preview.ignoredColumns ?? [],
    rows: preview.rows.map(({ dedupeHash: _hash, ownMove: _own, ...row }) => ({
      ...row,
      manualMatch: row.manualMatch ? manualDto(row.manualMatch) : null,
      fixedFrom: row.fixedFrom ? issueDto(row.fixedFrom) : null,
      guess: guesses.get(row.index) ?? null,
    })),
    unmatchedManual: (preview.unmatchedManual ?? []).map(manualDto),
    missingExpected: (preview.missingExpected ?? []).map(manualDto),
    comparison: preview.comparison ?? null,
  }
}

/** A manual transaction of the preview, fields added later defaulted. */
function manualDto(m: ManualExpenseSummary): ManualExpenseMatchDto {
  return {
    ...m,
    expected: m.expected ?? null,
    // A match before #1019 was always of the same amount.
    reason: m.reason ?? null,
    captured: m.captured ?? false,
    maybeDeclined: m.maybeDeclined ?? false,
    foreign: m.foreign ?? null,
  }
}

export async function toDetail(
  executor: Executor,
  record: SelectImport,
  name: string,
): Promise<ImportDetailDto> {
  const [alreadyImported, profile] = await Promise.all([
    previousImport(executor, record),
    profileName(executor, record.profileId),
  ])
  return {
    ...toSummary(record, name, profile),
    alreadyImported,
    undo: record.committedAt
      ? await undoImpact(executor, record.id, record.source)
      : null,
    preview: record.preview
      ? await previewDto(executor, record.accountId, record.preview)
      : null,
  }
}
