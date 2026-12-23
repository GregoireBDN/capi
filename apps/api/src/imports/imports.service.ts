import { RecurringService } from '#/recurring'
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { desc, eq, getTableColumns } from 'drizzle-orm'
import { createHash, randomUUID } from 'node:crypto'
import { currentDedupeKey } from '#/common/encryption/user-text'
import { AfterImportHooks } from '#/common/hooks/after-import'
import { CategorizationRulesService } from '#/categories'
import { DatabaseService } from '#/database/database.service'
import {
  accountsTable,
  importProfilesTable,
  importsTable,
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
import {
  buildPreview,
  type ImportPeriod,
  periodOf,
  toParsedRow,
} from '#/imports/preview/build-preview'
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
  rowsForCommit,
  settleManualExpenses,
} from './commit-writes'
import { advanceFeed, rewindFeed } from './connections/connection-feed'
import type { ConnectionRead } from './connections/connection-imports'
import { accountForImport } from './importable-account'
import { identifyStatements } from './identify-statements'
import {
  accountName,
  type Db,
  type Executor,
  toDetail,
  toSummary,
  type Tx,
} from './import-detail'
import { discardConnectionPreviews, storePending } from './pending-imports'
import { transactionValues } from './transaction-values'
import {
  BANK_READERS,
  pagesToIdentify,
  parseWith,
  readerFor,
} from './upload-reading'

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

/** The lines of an import and the days they cover. */
interface ImportLines {
  rows: ParsedRow[]
  issues: ParseIssue[]
  period: ImportPeriod
}

const { preview: _preview, ...importColumns } = getTableColumns(importsTable)

/**
 * Import pipeline: upload → preview (nothing written but the pending import)
 * → commit (transactions written atomically) → optional undo. Never logs
 * labels, amounts or balances: errors carry line numbers and column names.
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
    // Documents other domains read (a payslip): `identify` asks them; what
    // other domains do after a commit (« Toujours régler d'avance », #1070).
    @Optional() private readonly documents?: DocumentReaders,
    @Optional() private readonly afterImport?: AfterImportHooks,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  /**
   * Parses, classifies and categorizes a bank export and stores the result as
   * a pending import. No transaction is written.
   */
  async preview(input: PreviewImportInput): Promise<ImportDetailDto> {
    const account = await accountForImport(this.db, input.accountId)
    const { reader, file } = await readerFor(input, this.profilesService)
    const source = reader.format
    const parsed = parseWith(reader, {
      ...file,
      accountType: account.type,
      statement: input.statement,
    })
    const profileId = parsed.profileId ?? null
    const fileHash = createHash('sha256').update(input.buffer).digest('hex')
    const period = periodOf(parsed.rows)

    const { preview, counts } = await this.classify(this.db, account.id, {
      rows: parsed.rows,
      issues: parsed.issues,
      period,
    })
    preview.ignoredColumns = parsed.ignoredColumns ?? []
    if (parsed.number) {
      // Learnt by the account on commit; the number itself is dropped here.
      preview.statementNumberHash = statementNumberHash(parsed.number)
    }

    const created = await this.db.transaction(async (tx) => {
      if (profileId) {
        await tx
          .update(importProfilesTable)
          .set({ lastUsedAt: new Date() })
          .where(eq(importProfilesTable.id, profileId))
      }
      return storePending(
        tx,
        {
          accountId: account.id,
          source,
          profileId,
          fileName: input.fileName,
          fileHash,
          ...period,
        },
        { preview, counts },
      )
    })
    return toDetail(this.db, created, account.name)
  }

  /**
   * The preview of what a bank connection read (#1313), like a file's; null
   * when there is nothing to confirm: every row is stored already, and no
   * expected charge is missing. The days then count as read at once. It
   * takes the place of the account's last such preview, never confirmed.
   */
  async previewConnection(
    input: ConnectionRead,
  ): Promise<ImportDetailDto | null> {
    const account = await accountForImport(this.db, input.accountId)
    const { rows, issues, days } = input
    const period = { periodStart: days.from, periodEnd: days.to }
    return this.db.transaction(async (tx) => {
      const { preview, counts } = await this.classify(tx, account.id, {
        rows,
        issues,
        period,
      })
      await discardConnectionPreviews(tx, account.id)
      if (
        counts.duplicates === counts.rows &&
        counts.issues === 0 &&
        !preview.missingExpected?.length
      ) {
        await advanceFeed(tx, account.id, days.to)
        return null
      }
      const created = await storePending(
        tx,
        {
          accountId: account.id,
          source: 'bank_connection',
          profileId: null,
          fileName: input.bankName,
          // No file to spot again: each read is its own.
          fileHash: createHash('sha256').update(randomUUID()).digest('hex'),
          ...period,
        },
        { preview, counts },
      )
      return toDetail(tx, created, account.name)
    })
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
      const { toInsert, skipped, overrides, manual, replaced } =
        await rowsForCommit(tx, { record, preview, dto }, this.rulesService)
      const values = await transactionValues(tx, record, {
        rows: toInsert,
        overrides,
        replaced,
      })
      const insertedIds = await insertRows(tx, values, { toInsert, replaced })
      await settleManualExpenses(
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
      if (record.source === 'bank_connection') {
        await advanceFeed(tx, record.accountId, record.periodEnd!)
      }
      return toDetail(tx, committed, await accountName(tx, committed.accountId))
    })
    await this.afterImport?.run()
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

  /** Puts a line typed in the preview back as unreadable (#433), re-checked. */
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

      // A connection's days are the ones read, whatever is typed (#1313).
      const { periodStart, periodEnd } =
        record.source === 'bank_connection' ? record : periodOf(rows)
      const { preview, counts } = await this.classify(tx, record.accountId, {
        rows,
        issues,
        period: { periodStart, periodEnd },
      })
      preview.ignoredColumns = current.ignoredColumns ?? []
      for (const row of preview.rows) {
        row.fixedFrom = fixedFrom.get(row.lineNumber) ?? null
      }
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
    { rows, issues, period }: ImportLines,
  ) {
    const { periodStart, periodEnd } = period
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
      period,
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
        .select(importColumns)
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
      if (record.committedAt && record.source === 'bank_connection') {
        await rewindFeed(tx, record.accountId, record.periodStart!)
      }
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
}
