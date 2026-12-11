import { RecurringService } from '#/recurring'
import { reattach } from '#/database/reattach'
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { and, desc, eq, getTableColumns, isNull, lt } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { currentDedupeKey } from '#/common/encryption/user-text'
import { isImportedAccount } from '#/accounts'
import { CategorizationRulesService } from '#/categories'
import { DatabaseService } from '#/database/database.service'
import {
  accountsTable,
  importProfilesTable,
  importsTable,
<<<<<<< HEAD
  type InsertTransaction,
  type SelectImport,
  recurringItemsTable,
  transactionSplitsTable,
=======
>>>>>>> 70214dbc (refactor(imports): split imports.service into reading, commit, values and detail files (#973))
  transactionsTable,
} from '#/database/schema'
import {
  loadExistingForRange,
  loadPreviousBalance,
} from '#/imports/dedupe/dedupe.repository'
import type { ParsedRow } from '#/imports/parsers/parsed-row'
import type { ParseIssue } from '#/common/files/parse-issue'
import { statementNumberHash } from '#/imports/identify/statement-number'
import { isPdf } from '#/imports/pdf/pdf-text'
import { ImportProfilesService } from '#/imports/profiles/import-profiles.service'
import { DocumentReaders } from '#/imports/readers/document-readers'
import { loadManualExpenses } from '#/imports/reconcile/manual-match.repository'
import { restoreAbsorbedManual } from '#/imports/undo/import-undo'
import { deletePaymentsOfShares } from '#/owed'
import { SharedBudgetsService } from '#/shared-budgets'
import { linkMatchingTransfers } from '#/transactions'
import { buildPreview, periodOf } from '#/imports/preview/build-preview'
import type {
  ImportPreviewData,
  PreviewRow,
} from '#/imports/preview/preview.types'
import type {
  CommitImportDto,
  FixImportLineDto,
  DeleteImportResultDto,
  ImportDetailDto,
  IdentifiedDocumentDto,
  ImportSummaryDto,
  UploadSource,
} from './dto/import.dto'
import {
  flagYearlyFees,
  insertRows,
  learnStatementNumber,
  lockPending,
  reconcileManual,
  rowsToWrite,
  settleManualExpenses,
} from './commit-writes'
import { identifyStatements } from './identify-statements'
import {
  accountName,
  type Db,
  type Executor,
  toDetail,
  toSummary,
  type Tx,
} from './import-detail'
import { transactionValues } from './transaction-values'
import {
  BANK_READERS,
  pagesToIdentify,
  parseWith,
  readerFor,
} from './upload-reading'

/** Pending previews older than this are discarded when the next one is made. */
export const PENDING_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000

const FILE_NAME_MAX = 255

export interface PreviewImportInput {
  accountId: string
  /** Omitted: recognised from the header (saved profile, CIC, standard). */
  source?: UploadSource
  /** A saved profile to read the file with (#431). */
  profileId?: string
  fileName: string
  buffer: Buffer
  /** A statement PDF of several accounts: the one to read (#793). */
  statement?: number
}

const { preview: _preview, ...importColumns } = getTableColumns(importsTable)

/**
 * Import pipeline: upload → preview (nothing written but the pending import)
 * → commit (transactions written atomically) → optional undo.
 *
 * Never logs labels, amounts or balances: errors carry line numbers and
 * column names only.
 */
@Injectable()
export class ImportsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly rulesService: CategorizationRulesService,
    private readonly profilesService: ImportProfilesService,
    // Optional so the service can be built without it (tests, scripts).
    @Optional() private readonly recurringService?: RecurringService,
    @Optional() private readonly sharedBudgets?: SharedBudgetsService,
    // Documents other domains read (a payslip): `identify` asks them.
    @Optional() private readonly documents?: DocumentReaders,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  /**
   * Parses, classifies and categorizes a bank export and stores the result as
   * a pending import. No transaction is written.
   */
  async preview(input: PreviewImportInput): Promise<ImportDetailDto> {
    const account = await this.findAccountForImport(input.accountId)
    const { reader, file } = await readerFor(input, this.profilesService)
    const source = reader.format
    const parsed = parseWith(reader, {
      ...file,
      accountType: account.type,
      statement: input.statement,
    })
    const profileId = parsed.profileId ?? null
    const fileHash = createHash('sha256').update(input.buffer).digest('hex')
    const { periodStart, periodEnd } = periodOf(parsed.rows)

    const { preview, counts } = await this.classify(
      this.db,
      account.id,
      parsed.rows,
      parsed.issues,
    )
    preview.ignoredColumns = parsed.ignoredColumns ?? []
    if (parsed.number) {
      // Learnt by the account on commit; the number itself is dropped here.
      preview.statementNumberHash = statementNumberHash(parsed.number)
    }

    const created = await this.db.transaction(async (tx) => {
      await this.discardStalePreviews(tx)
      if (profileId) {
        await tx
          .update(importProfilesTable)
          .set({ lastUsedAt: new Date() })
          .where(eq(importProfilesTable.id, profileId))
      }
      const [row] = await tx
        .insert(importsTable)
        .values({
          accountId: account.id,
          source,
          profileId,
          fileName: cleanFileName(input.fileName),
          fileHash,
          periodStart,
          periodEnd,
          rowCount: counts.rows,
          newCount: counts.new,
          duplicateCount: counts.duplicates,
          conflictCount: counts.conflicts,
          issueCount: counts.issues,
          preview,
        })
        .returning()
      return row
    })
    return toDetail(this.db, created, account.name)
  }

  /**
   * Writes the rows the preview proposed, in one database transaction:
   * `new` rows, and `conflict` rows resolved as `import` (the others are
   * skipped). Rows stored by another import since the preview are counted as
   * duplicates (`ON CONFLICT DO NOTHING` on the dedupe hash).
   *
   * Expenses noted by hand are reconciled again against their current state
   * (one may have been noted, edited or deleted since the preview): a `new`
   * row matching one replaces it, keeping its category and note, and the
   * unmatched ones of the period are flagged for review.
   */
  async commit(id: string, dto: CommitImportDto): Promise<ImportDetailDto> {
    const detail = await this.db.transaction(async (tx) => {
      const { record, preview } = await lockPending(tx, id)
      const { toInsert, skipped, overrides } = rowsToWrite(preview.rows, dto)
      const { manual, replaced } = await reconcileManual(tx, record, toInsert)
      const values = await transactionValues(tx, record, {
        rows: toInsert,
        overrides,
        replaced,
      })
<<<<<<< HEAD
      let inserted = 0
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
        inserted += written.length
        insertedIds.push(...written.map((row) => row.id))
        // The split of a manual transaction moves to its bank row (same
        // amount, so the parts still sum to it); an expected charge billed
        // at another price (#661) loses its split.
        for (const row of written) {
          const absorbed = replacing.get(row.dedupeHash)
          if (absorbed === undefined) continue
          const manualId = absorbed.id
          const bank = toInsert.find((r) => r.dedupeHash === row.dedupeHash)
          if (bank?.amountCents === absorbed.amountCents) {
            await tx
              .update(transactionSplitsTable)
              .set({ transactionId: row.id })
              .where(eq(transactionSplitsTable.transactionId, manualId))
          }
          // What hangs on it follows (owed, envelopes, estimate lines).
          await reattach(tx, manualId, row.id)
          // A subscription added by hand takes its first bank row's
          // merchant (#914), so its next rows are its charges.
          if (absorbed.expected?.byAmount && bank) {
            await adoptBankRowKey(
              tx,
              absorbed.expected.recurringItemId,
              bank.rawLabel,
              bank.amountCents,
            )
          }
        }
      }

      await this.settleManualExpenses(
=======
      const insertedIds = await insertRows(tx, values, { toInsert, replaced })
      await settleManualExpenses(
>>>>>>> 70214dbc (refactor(imports): split imports.service into reading, commit, values and detail files (#973))
        tx,
        { record, manual },
        { replaced, decisions: dto.expectedDecisions ?? [] },
      )
      await this.afterInsert(tx, { toInsert, insertedIds })
      if (preview.statementNumberHash) {
        await learnStatementNumber(
          tx,
          record.accountId,
          preview.statementNumberHash,
        )
      }
      const previewDuplicates = preview.rows.filter(
        (row) => row.status === 'duplicate',
      ).length
      const inserted = insertedIds.length
      const [committed] = await tx
        .update(importsTable)
        .set({
          insertedCount: inserted,
          duplicateCount: previewDuplicates + (values.length - inserted),
          skippedCount: skipped,
          committedAt: new Date(),
          preview: null,
        })
        .where(eq(importsTable.id, id))
        .returning()
      return toDetail(tx, committed, await accountName(tx, committed.accountId))
    })
    // New transactions may start, continue or end recurring series.
    this.recurringService?.detectInBackground()
    return detail
  }

  /** Links transfers, flags yearly fees and refreshes shared budgets. */
  private async afterInsert(
    tx: Tx,
    {
      toInsert,
      insertedIds,
    }: { toInsert: PreviewRow[]; insertedIds: string[] },
  ) {
    // The other side of a transfer between two cash accounts (#296).
    await linkMatchingTransfers(tx, insertedIds)
    await flagYearlyFees(tx, insertedIds)
    // The user's months in a shared budget (#562): the other sees them
    // without waiting for the user's next visit.
    await this.sharedBudgets?.syncAll(tx, [
      ...new Set(toInsert.map((row) => row.bookingDate.slice(0, 7))),
    ])
  }

  /**
   * Types a line of a pending import that could not be read (#433), or
   * types again a line fixed before, then checks the whole file again:
   * dedupe (the occurrence index counts in file order), continuity,
   * reconciliation with manual expenses and the rules. Only unreadable
   * lines can be typed: a read row typed differently would get another
   * dedupe hash, and re-importing the file would bring it back twice.
   * Nothing is written but the pending import.
   */
  async fixLine(
    id: string,
    lineNumber: number,
    dto: FixImportLineDto,
  ): Promise<ImportDetailDto> {
    const rawLabel = dto.rawLabel.trim().replace(/\s+/g, ' ')
    if (rawLabel === '') {
      throw new BadRequestException('rawLabel must not be empty')
    }
    return this.reviseLines(id, (preview) => {
      const issue =
        preview.issues.find((i) => i.lineNumber === lineNumber) ??
        preview.rows.find((row) => row.lineNumber === lineNumber)?.fixedFrom
      if (!issue) throw this.notFixable(preview, lineNumber)
      return {
        drop: lineNumber,
        add: {
          row: {
            lineNumber,
            bookingDate: dto.bookingDate,
            valueDate: dto.valueDate ?? null,
            amountCents: dto.amountCents,
            balanceAfterCents: dto.balanceAfterCents ?? null,
            rawLabel,
          },
          fixedFrom: issue,
        },
      }
    })
  }

  /**
   * Puts a line typed in the preview back as unreadable (#433): it is left
   * out of the import again, and the file is checked again.
   */
  async unfixLine(id: string, lineNumber: number): Promise<ImportDetailDto> {
    return this.reviseLines(id, (preview) => {
      const row = preview.rows.find((r) => r.lineNumber === lineNumber)
      if (!row?.fixedFrom) {
        throw new NotFoundException(`Line ${lineNumber} was not typed by hand`)
      }
      return { drop: lineNumber, restore: row.fixedFrom }
    })
  }

  private notFixable(preview: ImportPreviewData, lineNumber: number) {
    return preview.rows.some((row) => row.lineNumber === lineNumber)
      ? new BadRequestException(
          `Line ${lineNumber} was read: only unreadable lines can be typed`,
        )
      : new NotFoundException(`No unreadable line ${lineNumber}`)
  }

  /**
   * Changes the lines of a pending import and classifies them again, under
   * the import's lock. `drop` leaves a line out of the rows and the issues;
   * `add` puts a typed row in; `restore` puts an issue back.
   */
  private async reviseLines(
    id: string,
    change: (preview: ImportPreviewData) => {
      drop: number
      add?: { row: ParsedRow; fixedFrom: ParseIssue }
      restore?: ParseIssue
    },
  ): Promise<ImportDetailDto> {
    return this.db.transaction(async (tx) => {
      const { record, preview: current } = await lockPending(tx, id)
      const { drop, add, restore } = change(current)

      const fixedFrom = new Map<number, ParseIssue>()
      const rows: ParsedRow[] = []
      for (const row of current.rows) {
        if (row.lineNumber === drop) continue
        rows.push(toParsedRow(row))
        if (row.fixedFrom) fixedFrom.set(row.lineNumber, row.fixedFrom)
      }
      if (add) {
        rows.push(add.row)
        fixedFrom.set(add.row.lineNumber, add.fixedFrom)
      }
      rows.sort((a, b) => a.lineNumber - b.lineNumber)
      const issues = current.issues.filter((i) => i.lineNumber !== drop)
      if (restore) issues.push(restore)
      issues.sort((a, b) => a.lineNumber - b.lineNumber)

      const { preview, counts } = await this.classify(
        tx,
        record.accountId,
        rows,
        issues,
      )
      preview.ignoredColumns = current.ignoredColumns ?? []
      for (const row of preview.rows) {
        row.fixedFrom = fixedFrom.get(row.lineNumber) ?? null
      }
      const { periodStart, periodEnd } = periodOf(rows)
      const [updated] = await tx
        .update(importsTable)
        .set({
          periodStart,
          periodEnd,
          rowCount: counts.rows,
          newCount: counts.new,
          duplicateCount: counts.duplicates,
          conflictCount: counts.conflicts,
          issueCount: counts.issues,
          preview,
        })
        .where(eq(importsTable.id, id))
        .returning()
      return toDetail(tx, updated, await accountName(tx, record.accountId))
    })
  }

  /**
   * Classifies parsed rows against the account as it is now: the stored
   * transactions around their dates, the balance they continue from, the
   * manual expenses to reconcile and the rules.
   */
  private async classify(
    executor: Executor,
    accountId: string,
    rows: ParsedRow[],
    issues: ParseIssue[],
  ) {
    const { periodStart, periodEnd } = periodOf(rows)
    const [existing, manual, previousBalanceCents, ruleSet] = await Promise.all(
      [
        periodStart && periodEnd
          ? loadExistingForRange(executor, accountId, periodStart, periodEnd)
          : [],
        periodStart && periodEnd
          ? loadManualExpenses(executor, accountId, periodStart, periodEnd)
          : [],
        periodStart
          ? loadPreviousBalance(executor, accountId, periodStart)
          : null,
        this.rulesService.loadRuleSet(),
      ],
    )
    return buildPreview({
      accountId,
      rows,
      issues,
      existing,
      previousBalanceCents,
      ruleSet,
      manual,
      dedupeKey: currentDedupeKey(),
    })
  }

  /** Every import, newest first, without rows. */
  async list(): Promise<ImportSummaryDto[]> {
    const rows = await this.db
      .select({
        ...importColumns,
        accountName: accountsTable.name,
        profileName: importProfilesTable.name,
      })
      .from(importsTable)
      .innerJoin(accountsTable, eq(accountsTable.id, importsTable.accountId))
      .leftJoin(
        importProfilesTable,
        eq(importProfilesTable.id, importsTable.profileId),
      )
      .orderBy(desc(importsTable.createdAt), desc(importsTable.id))
    return rows.map(({ accountName: name, profileName, ...record }) =>
      toSummary(record, name, profileName),
    )
  }

  async findOne(id: string): Promise<ImportDetailDto> {
    const [row] = await this.db
      .select({
        ...getTableColumns(importsTable),
        accountName: accountsTable.name,
      })
      .from(importsTable)
      .innerJoin(accountsTable, eq(accountsTable.id, importsTable.accountId))
      .where(eq(importsTable.id, id))
    if (!row) throw new NotFoundException('Import not found')
    const { accountName: name, ...record } = row
    return toDetail(this.db, record, name)
  }

  /**
   * Discards a pending import, or undoes a committed one: the import and the
   * transactions it wrote are deleted, with what was done on them by hand
   * (counted beforehand in the detail's `undo`). The manual transactions its
   * rows absorbed on reconciliation are put back first (#371).
   */
  async remove(id: string): Promise<DeleteImportResultDto> {
    const result = await this.db.transaction(async (tx) => {
      const [record] = await tx
        .select({ id: importsTable.id, committedAt: importsTable.committedAt })
        .from(importsTable)
        .where(eq(importsTable.id, id))
        .for('update')
      if (!record) throw new NotFoundException('Import not found')

      const restoredManual = record.committedAt
        ? await restoreAbsorbedManual(tx, id)
        : 0
      // Shares on the rows go with them, repayments included (counted in
      // the warning); the database refuses that anywhere else (#438).
      await deletePaymentsOfShares(
        tx,
        tx
          .select({ id: transactionsTable.id })
          .from(transactionsTable)
          .where(eq(transactionsTable.importId, id)),
      )
      // Explicit rather than through the cascade, to count them.
      const removed = await tx
        .delete(transactionsTable)
        .where(eq(transactionsTable.importId, id))
        .returning({ id: transactionsTable.id })
      await tx.delete(importsTable).where(eq(importsTable.id, id))
      return {
        id,
        result: record.committedAt
          ? ('undone' as const)
          : ('discarded' as const),
        removedTransactions: removed.length,
        restoredManual,
      }
    })
    // Removed transactions may end or shorten recurring series.
    if (result.result === 'undone') this.recurringService?.detectInBackground()
    return result
  }

  // --- Helpers --------------------------------------------------------------

  private async findAccountForImport(accountId: string) {
    const [account] = await this.db
      .select()
      .from(accountsTable)
      .where(eq(accountsTable.id, accountId))
      .limit(1)
    if (!account) {
      throw new BadRequestException('accountId does not match any account')
    }
    if (!isImportedAccount(account)) {
      throw new BadRequestException(
        'Bank exports can only be imported into a checking or savings account fed by imports (not « Solde seul »)',
      )
    }
    if (account.archivedAt) {
      throw new BadRequestException('Cannot import into an archived account')
    }
    return account
  }

  /**
   * What a PDF is and where it goes (#793), without writing anything: a CIC
   * statement (one entry per account it holds, with the account its number
   * was imported into before), a payslip Capi reads, or `unknown` (a scan,
   * a locked file, any other layout): never guessed.
   */
  async identify(buffer: Buffer): Promise<IdentifiedDocumentDto> {
    if (!isPdf(buffer)) {
      throw new BadRequestException('Not a PDF')
    }
    const pages = await pagesToIdentify(buffer)
    if (!pages) return { kind: 'unknown', statements: [] }
    const document = this.documents?.find({ pages })
    if (document) return { kind: document.format, statements: [] }
    if (!BANK_READERS.get('cic_pdf')?.accepts({ bytes: buffer, pages })) {
      return { kind: 'unknown', statements: [] }
    }
    return identifyStatements(this.db, pages)
  }

  /** Lazy clean-up: pending previews nobody committed within the TTL. */
  private async discardStalePreviews(executor: Executor): Promise<void> {
    await executor
      .delete(importsTable)
      .where(
        and(
          isNull(importsTable.committedAt),
          lt(
            importsTable.createdAt,
            new Date(Date.now() - PENDING_PREVIEW_TTL_MS),
          ),
        ),
      )
  }
}

/** A preview row back to the parsed row it was built from. */
function toParsedRow(row: PreviewRow): ParsedRow {
  return {
    lineNumber: row.lineNumber,
    bookingDate: row.bookingDate,
    valueDate: row.valueDate,
    amountCents: row.amountCents,
    balanceAfterCents: row.balanceAfterCents,
    rawLabel: row.rawLabel,
  }
}

/** Base name only (browsers may send a path), bounded to the column size. */
function cleanFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop()?.trim() ?? ''
  return (base === '' ? 'upload.csv' : base).slice(0, FILE_NAME_MAX)
}
