import { adoptBankRowKey, PREPAID_SUGGESTION_MIN_CENTS } from '#/recurring'
import { prepaidSuggestions, seriesMerchantKey } from '#/recurring'
import { RecurringService } from '#/recurring'
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import {
  and,
  desc,
  eq,
  getTableColumns,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
  or,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { createHash } from 'node:crypto'
import { currentDedupeKey } from '#/common/encryption/user-text'
import { isKeyedDedupeHash } from '#/imports/dedupe/dedupe'
import { isImportedAccount } from '#/accounts'
import { CategorizationRulesService, defaultKind } from '#/categories'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  importProfilesTable,
  categorizationRulesTable,
  importsTable,
  type InsertTransaction,
  type SelectImport,
  receivablePaymentsTable,
  receivablesTable,
  recurringItemsTable,
  envelopeMovementsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import {
  loadExistingForRange,
  loadPreviousBalance,
} from '#/imports/dedupe/dedupe.repository'
import { CicCsvFormatError } from '#/imports/parsers/cic-csv.parser'
import type { ParsedRow } from '#/imports/parsers/parsed-row'
import type { ParseIssue } from '#/common/files/parse-issue'
import {
  CicPdfFormatError,
  parseCicPdfStatements,
} from '#/imports/parsers/cic-pdf.parser'
import {
  statementNumberHash,
  statementNumberHashes,
} from '#/imports/identify/statement-number'
import {
  isPdf,
  pdfReadHttpError,
  PdfReadError,
  readPdfText,
  type PdfPage,
} from '#/imports/pdf/pdf-text'
import { HeaderReader } from '#/imports/profiles/detect-format'
import { ImportProfilesService } from '#/imports/profiles/import-profiles.service'
import type { CsvProfile } from '#/imports/profiles/profile.types'
import type {
  BankFile,
  BankReader,
  BankReading,
} from '#/imports/readers/bank-file'
import { bankReaders } from '#/imports/readers/bank-readers'
import { DocumentReaders } from '#/imports/readers/document-readers'
import { assertImportLineCap } from '#/imports/upload/line-cap'
import {
  CsvFormatError,
  decodeCsv,
  tableOf,
} from '#/imports/profiles/read-table'
import { standardProfileFor } from '#/imports/profiles/standard-format'
import {
  matchManualExpenses,
  missingExpected,
  unmatchedInPeriod,
} from '#/imports/reconcile/manual-match'
import {
  loadManualExpenses,
  noteFromManual,
  type StoredManualExpense,
} from '#/imports/reconcile/manual-match.repository'
import { restoreAbsorbedManual, undoImpact } from '#/imports/undo/import-undo'
import { deletePaymentsOfShares } from '#/owed'
import { SharedBudgetsService } from '#/shared-budgets'
import { linkMatchingTransfers } from '#/transactions'
import { buildPreview, periodOf } from '#/imports/preview/build-preview'
import {
  type ImportPreviewData,
  PREVIEW_VERSION,
  type PreviewRow,
} from '#/imports/preview/preview.types'
import type {
  CommitImportDto,
  ExpectedDecisionDto,
  FixImportLineDto,
  DeleteImportResultDto,
  ImportDetailDto,
  IdentifiedDocumentDto,
  ImportSummaryDto,
  UploadSource,
} from './dto/import.dto'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
type Executor = Db | Tx

/** Pending previews older than this are discarded when the next one is made. */
export const PENDING_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000

/** Rows per `INSERT` on commit (well below the bind-parameter limit). */
const INSERT_CHUNK_SIZE = 500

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

/** Start of the 400 message for a file no reader recognises. */
export const UNRECOGNISED_FORMAT_MESSAGE = 'Unrecognised CSV format'

/** Start of the 400 message for a PDF no reader recognises (#790). */
export const UNRECOGNISED_PDF_MESSAGE = 'Unrecognised PDF format'

/** The reader a file goes through, and the file as it sees it. */
interface Reading {
  reader: BankReader
  file: BankFile
}

/** Every bank format, in the order a file is recognised (#974). */
const BANK_READERS = bankReaders()

/** Import row without the (large) preview column. */
type ImportRecord = Omit<SelectImport, 'preview'>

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
    const { reader, file } = await this.readerFor(input)
    const source = reader.format
    const parsed = this.parse(reader, {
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
    return this.toDetail(created, account.name, this.db)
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
      // Locks the import: a concurrent commit or undo waits, then sees the result.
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
        throw new ConflictException(
          'This preview is outdated: upload the file again',
        )
      }

      const rows = preview.rows
      // A preview made before the user's labels moved under their key holds
      // unkeyed hashes (#747): they would no longer match the stored ones.
      const keyed = currentDedupeKey() !== null
      if (rows.some((row) => isKeyedDedupeHash(row.dedupeHash) !== keyed)) {
        throw new ConflictException(
          'This preview is outdated: upload the file again',
        )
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

      const toInsert = rows.filter(
        (row) =>
          row.status === 'new' ||
          (row.status === 'conflict' &&
            resolutions.get(row.index)?.action === 'import'),
      )
      const skipped = rows.filter(
        (row) =>
          row.status === 'conflict' &&
          resolutions.get(row.index)?.action !== 'import',
      ).length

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
      const matches = matchManualExpenses(
        toInsert.map((row) =>
          row.status === 'new'
            ? {
                ...row,
                // The key of its recurring series (#773).
                merchantKey: seriesMerchantKey(row.rawLabel, row.amountCents),
              }
            : null,
        ),
        manual,
      )
      const replaced = new Map<number, StoredManualExpense>()
      toInsert.forEach((row, k) => {
        const id = matches[k]
        if (id !== null) replaced.set(row.index, manualById.get(id)!)
      })

      const values = await this.transactionValues(
        tx,
        record,
        toInsert,
        new Map([...overrides].map(([i, o]) => [i, o.categoryId])),
        replaced,
      )
      // Bank row (by dedupe hash) replacing each manual transaction.
      const replacing = new Map<string, StoredManualExpense>()
      toInsert.forEach((row) => {
        const manualRow = replaced.get(row.index)
        if (manualRow) replacing.set(row.dedupeHash, manualRow)
      })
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
          // So do what is owed on it and the repayments linked to it (#359).
          await tx
            .update(receivablesTable)
            .set({ transactionId: row.id })
            .where(eq(receivablesTable.transactionId, manualId))
          await tx
            .update(receivablePaymentsTable)
            .set({ transactionId: row.id })
            .where(eq(receivablePaymentsTable.transactionId, manualId))
          // And what an envelope paid of it or carried with it (ADR 0008).
          await tx
            .update(envelopeMovementsTable)
            .set({ transactionId: row.id })
            .where(eq(envelopeMovementsTable.transactionId, manualId))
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
        tx,
        record,
        manual,
        replaced,
        dto.expectedDecisions ?? [],
      )
      // The other side of a transfer between two cash accounts (#296).
      await linkMatchingTransfers(tx, insertedIds)
      await this.flagYearlyFees(tx, insertedIds)
      // The user's months in a shared budget (#562): the other sees them
      // without waiting for the user's next visit.
      await this.sharedBudgets?.syncAll(tx, [
        ...new Set(toInsert.map((row) => row.bookingDate.slice(0, 7))),
      ])

      if (preview.statementNumberHash) {
        await this.learnStatementNumber(
          tx,
          record.accountId,
          preview.statementNumberHash,
        )
      }

      const previewDuplicates = rows.filter(
        (row) => row.status === 'duplicate',
      ).length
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
      const accountName = await this.accountName(tx, committed.accountId)
      return this.toDetail(committed, accountName, tx)
    })
    // New transactions may start, continue or end recurring series.
    this.recurringService?.detectInBackground()
    return detail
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
      const [record] = await tx
        .select()
        .from(importsTable)
        .where(eq(importsTable.id, id))
        .for('update')
      if (!record) throw new NotFoundException('Import not found')
      if (record.committedAt) {
        throw new ConflictException('This import was already committed')
      }
      const current = record.preview
      if (!current || current.version !== PREVIEW_VERSION) {
        throw new ConflictException(
          'This preview is outdated: upload the file again',
        )
      }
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
      return this.toDetail(
        updated,
        await this.accountName(tx, record.accountId),
        tx,
      )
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
    return rows.map(({ accountName, profileName, ...record }) =>
      toSummary(record, accountName, profileName),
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
    const { accountName, ...record } = row
    return this.toDetail(record, accountName, this.db)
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
    const pages = await this.pagesToIdentify(buffer)
    if (!pages) return { kind: 'unknown', statements: [] }
    const document = this.documents?.find({ pages })
    if (document) return { kind: document.format, statements: [] }
    if (!BANK_READERS.get('cic_pdf')?.accepts({ bytes: buffer, pages })) {
      return { kind: 'unknown', statements: [] }
    }

    let statements
    try {
      statements = parseCicPdfStatements(pages)
    } catch (error) {
      if (error instanceof CicPdfFormatError) {
        throw new BadRequestException(error.message)
      }
      throw error
    }
    const accounts = (
      await this.db
        .select({
          id: accountsTable.id,
          type: accountsTable.type,
          balanceOnly: accountsTable.balanceOnly,
          archivedAt: accountsTable.archivedAt,
          statementNumberHash: accountsTable.statementNumberHash,
        })
        .from(accountsTable)
        .orderBy(accountsTable.position, accountsTable.createdAt)
    ).filter((account) => isImportedAccount(account) && !account.archivedAt)

    return {
      kind: 'bank_statement',
      statements: statements.map((statement, index) => {
        const hashes = new Set(statementNumberHashes(statement.number))
        const known = accounts.find(
          (account) =>
            account.statementNumberHash !== null &&
            hashes.has(account.statementNumberHash),
        )
        // Else the only account of its kind with no number yet, when the
        // PDF holds one statement of that kind (never two on one account).
        const sameKind = statements.filter((s) => s.kind === statement.kind)
        const free = accounts.filter(
          (account) =>
            account.type === statement.kind &&
            account.statementNumberHash === null,
        )
        const guess =
          !known && sameKind.length === 1 && free.length === 1
            ? free[0]
            : undefined
        const { periodStart, periodEnd } = periodOf(statement.rows)
        return {
          index,
          accountKind: statement.kind,
          accountId: known?.id ?? guess?.id ?? null,
          matchedBy: known ? 'number' : guess ? 'kind' : null,
          periodStart,
          periodEnd,
          rowCount: statement.rows.length,
        }
      }),
    }
  }

  /**
   * A PDF's text for `identify`, or null when it cannot be read: a scan, a
   * locked or broken file (Claude may read it, never guessed). Too large or
   * the reader busy: an error, like the preview's.
   */
  private async pagesToIdentify(buffer: Buffer): Promise<PdfPage[] | null> {
    try {
      return await readPdfText(buffer)
    } catch (error) {
      if (!(error instanceof PdfReadError)) throw error
      if (error.code === 'too_large' || error.code === 'busy') {
        throw pdfReadHttpError(error)
      }
      return null
    }
  }

  /**
   * The account now owns the statement number (#793): taken from any other
   * account of the user first (an account closed and its number moved, or a
   * first PDF filed in the wrong account and undone).
   */
  private async learnStatementNumber(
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

  /**
   * The reader of an upload: the profile asked for, the source asked for, or
   * the format recognised from the header (a saved profile first, then the
   * CIC export, then the standard format).
   */
  private async readerFor(input: PreviewImportInput): Promise<Reading> {
    const bytes = input.buffer
    if (
      input.source === 'cic_pdf' ||
      (input.source === undefined &&
        input.profileId === undefined &&
        isPdf(bytes))
    ) {
      return this.pdfReader(bytes)
    }
    // Every CSV reader holds the file's lines in memory: cap them first.
    assertImportLineCap(bytes)
    if (input.profileId !== undefined) {
      if (input.source !== undefined && input.source !== 'csv_profile') {
        throw new BadRequestException(
          'profileId goes with the csv_profile source only',
        )
      }
      const profile = await this.profilesService.findStored(input.profileId)
      return this.reading('csv_profile', { bytes, profile })
    }
    switch (input.source) {
      case 'cic_csv':
        return this.reading('cic_csv', { bytes })
      case 'csv_profile':
        throw new BadRequestException(
          'The csv_profile source needs a profileId',
        )
      case 'standard_csv': {
        const profile = this.standardProfile(bytes)
        if (!profile) {
          throw new BadRequestException(
            'Not the standard format: the header needs date, amount and label columns',
          )
        }
        return this.reading('standard_csv', { bytes, profile })
      }
      case undefined:
        return this.detected(bytes)
    }
  }

  /** The reader of a format asked for by name. */
  private reading(format: UploadSource, file: BankFile): Reading {
    const reader = BANK_READERS.get(format)
    if (!reader) throw new Error(`No reader registered for ${format}`)
    return { reader, file }
  }

  /** The first bank reader that recognises the file's header. */
  private async detected(bytes: Buffer): Promise<Reading> {
    const file: BankFile = {
      bytes,
      header: new HeaderReader(bytes),
      profiles: await this.profilesService.loadAll(),
    }
    const reader = BANK_READERS.find(file)
    if (!reader) {
      throw new BadRequestException(
        `${UNRECOGNISED_FORMAT_MESSAGE}: neither a CIC export, the standard format nor a saved profile`,
      )
    }
    return { reader, file }
  }

  /**
   * A PDF's text, read on the server (nothing leaves it), and the CIC
   * statement reader when the layout is CIC's; any other PDF is a 400 that
   * points to the Claude route (#790).
   */
  private async pdfReader(bytes: Buffer): Promise<Reading> {
    let pages: PdfPage[]
    try {
      pages = await readPdfText(bytes)
    } catch (error) {
      // The messages name the reason only, never the file's text.
      if (error instanceof PdfReadError) throw pdfReadHttpError(error)
      throw error
    }
    const file: BankFile = { bytes, pages }
    const reader = BANK_READERS.find(file)
    if (!reader) {
      throw new BadRequestException(
        `${UNRECOGNISED_PDF_MESSAGE}: only CIC statements are read; convert other documents to the standard format with Claude`,
      )
    }
    return { reader, file }
  }

  private standardProfile(buffer: Buffer): CsvProfile | null {
    try {
      const { text, encoding } = decodeCsv(buffer, null)
      // The header only: the rows are read once, by the parser (#859).
      const table = tableOf(text, encoding, null, { headerOnly: true })
      return standardProfileFor(table.headerKeys)
    } catch (error) {
      if (error instanceof CsvFormatError) {
        throw new BadRequestException(error.message)
      }
      throw error
    }
  }

  /** Reads with the reader; format errors become 400s naming columns only. */
  private parse(reader: BankReader, file: BankFile): BankReading {
    try {
      return reader.read(file)
    } catch (error) {
      // The messages name columns only, never file contents.
      if (
        error instanceof CicCsvFormatError ||
        error instanceof CicPdfFormatError ||
        error instanceof CsvFormatError
      ) {
        throw new BadRequestException(error.message)
      }
      throw error
    }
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

  /**
   * Flags for review the new large debits whose merchant was charged once
   * about a year before (#439): a yearly fee's second charge, offered as
   * « Prépayé 12 mois ? » in the review queue.
   */
  private async flagYearlyFees(tx: Tx, insertedIds: string[]): Promise<void> {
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
    if (renewals.length === 0) return
    await tx
      .update(transactionsTable)
      .set({ needsReview: true })
      .where(inArray(transactionsTable.id, renewals))
  }

  /**
   * Deletes the manual expenses replaced by bank rows and flags for review
   * the ones of the period left unmatched (`unmatchedInPeriod`).
   */
  private async settleManualExpenses(
    tx: Tx,
    record: SelectImport,
    manual: StoredManualExpense[],
    replaced: Map<number, StoredManualExpense>,
    decisions: readonly ExpectedDecisionDto[] = [],
  ): Promise<void> {
    const replacedIds = new Set([...replaced.values()].map((m) => m.id))
    if (record.periodStart && record.periodEnd) {
      // Expected charges with no bank row (#661): the owner's decision.
      const missing = missingExpected(
        manual,
        replacedIds,
        record.periodStart,
        record.periodEnd,
      )
      const actions = new Map(decisions.map((d) => [d.transactionId, d.action]))
      const flagged: string[] = []
      for (const m of missing) {
        const action = actions.get(m.id) ?? 'keep'
        if (action === 'keep') {
          flagged.push(m.id)
          continue
        }
        if (action === 'end') {
          // Cancelled from the occurrence's day (« Résilier »), unless an
          // earlier end date stands; only a confirmed item has one.
          await tx
            .update(recurringItemsTable)
            .set({ endedOn: m.expected!.on })
            .where(
              and(
                eq(recurringItemsTable.id, m.expected!.recurringItemId),
                eq(recurringItemsTable.status, 'confirmed'),
                or(
                  isNull(recurringItemsTable.endedOn),
                  gt(recurringItemsTable.endedOn, m.expected!.on),
                ),
              ),
            )
        }
        replacedIds.add(m.id)
      }
      if (flagged.length > 0) {
        await tx
          .update(transactionsTable)
          .set({ needsReview: true })
          .where(inArray(transactionsTable.id, flagged))
      }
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
    if (!record.periodStart || !record.periodEnd) return
    const unmatched = unmatchedInPeriod(
      manual,
      replacedIds,
      record.periodStart,
      record.periodEnd,
    )
    if (unmatched.length > 0) {
      await tx
        .update(transactionsTable)
        .set({ needsReview: true })
        .where(
          inArray(
            transactionsTable.id,
            unmatched.map((m) => m.id),
          ),
        )
    }
  }

  /**
   * Transactions to insert. A row replacing a manual expense takes its
   * category, kind, note and one-off flag. A category chosen in the preview
   * replaces the proposed one and clears the review flag. A category or rule deleted since
   * the preview is dropped (the row goes back to the review queue) rather
   * than failing the commit on its foreign key.
   */
  private async transactionValues(
    tx: Tx,
    record: SelectImport,
    rows: PreviewRow[],
    overrides: Map<number, string>,
    replaced: Map<number, StoredManualExpense> = new Map(),
  ): Promise<InsertTransaction[]> {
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
              counterpartAccountId:
                categorizationRulesTable.counterpartAccountId,
            })
            .from(categorizationRulesTable)
            .where(inArray(categorizationRulesTable.id, [...ruleIds]))
        : [],
    ])
    const kinds = new Map(categories.map((c) => [c.id, c.kind]))
    const knownRules = new Map(rules.map((r) => [r.id, r.counterpartAccountId]))
    /** A rule's destination account, on a transfer to another account. */
    const ruleCounterpart = (ruleId: string | null, kind: string) => {
      const counterpart = ruleId ? knownRules.get(ruleId) : null
      return kind === 'transfer' &&
        counterpart &&
        counterpart !== record.accountId
        ? counterpart
        : null
    }
    for (const categoryId of new Set(overrides.values())) {
      if (!kinds.has(categoryId)) {
        throw new BadRequestException(
          'categoryOverrides: categoryId does not match any category',
        )
      }
    }

    return rows.map((row) => {
      const manual = replaced.get(row.index)
      const base = {
        accountId: record.accountId,
        importId: record.id,
        bookingDate: row.bookingDate,
        valueDate: row.valueDate,
        amountCents: row.amountCents,
        balanceAfterCents: row.balanceAfterCents,
        rawLabel: row.rawLabel,
        merchant: row.merchant,
        dedupeHash: row.dedupeHash,
        ...(manual
          ? {
              note: noteFromManual(manual),
              isOneOff: manual.isOneOff,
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
              },
            }
          : {}),
      }
      const override = overrides.get(row.index)
      if (override) {
        return {
          ...base,
          categoryId: override,
          ruleId: null,
          kind: kinds.get(override)!,
          needsReview: false,
        }
      }
      if (manual) {
        // The category is the manual expense's current one (it is a foreign
        // key: it exists, or was deleted and is null).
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
      if (row.categoryId && !kinds.has(row.categoryId)) {
        return {
          ...base,
          categoryId: null,
          ruleId: null,
          kind: defaultKind(row.amountCents),
          needsReview: true,
        }
      }
      const ruleId =
        row.ruleId && knownRules.has(row.ruleId) ? row.ruleId : null
      return {
        ...base,
        categoryId: row.categoryId,
        ruleId,
        kind: row.kind,
        needsReview: row.needsReview,
        counterpartAccountId: ruleCounterpart(ruleId, row.kind),
      }
    })
  }

  private async accountName(executor: Executor, accountId: string) {
    const [account] = await executor
      .select({ name: accountsTable.name })
      .from(accountsTable)
      .where(eq(accountsTable.id, accountId))
    return account.name
  }

  private async toDetail(
    record: SelectImport,
    accountName: string,
    executor: Executor,
  ): Promise<ImportDetailDto> {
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

    const [profile] = record.profileId
      ? await executor
          .select({ name: importProfilesTable.name })
          .from(importProfilesTable)
          .where(eq(importProfilesTable.id, record.profileId))
      : []

    const preview = record.preview
    return {
      ...toSummary(record, accountName, profile?.name ?? null),
      alreadyImported: previous?.committedAt
        ? { importId: previous.id, committedAt: previous.committedAt }
        : null,
      undo: record.committedAt
        ? await undoImpact(executor, record.id, record.source)
        : null,
      preview: preview
        ? {
            previousBalanceCents: preview.previousBalanceCents,
            continuity: preview.continuity,
            issues: preview.issues.map(issueDto),
            ignoredColumns: preview.ignoredColumns ?? [],
            rows: preview.rows.map(({ dedupeHash: _hash, ...row }) => ({
              ...row,
              manualMatch: row.manualMatch
                ? {
                    ...row.manualMatch,
                    expected: row.manualMatch.expected ?? null,
                  }
                : null,
              fixedFrom: row.fixedFrom ? issueDto(row.fixedFrom) : null,
            })),
            unmatchedManual: (preview.unmatchedManual ?? []).map((m) => ({
              ...m,
              expected: m.expected ?? null,
            })),
            missingExpected: (preview.missingExpected ?? []).map((m) => ({
              ...m,
              expected: m.expected ?? null,
            })),
          }
        : null,
    }
  }
}

function toSummary(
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

/** Entries by row index; rejects out-of-range and repeated indexes. */
function indexByRow<T extends { rowIndex: number }>(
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

/** Base name only (browsers may send a path), bounded to the column size. */
function cleanFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop()?.trim() ?? ''
  return (base === '' ? 'upload.csv' : base).slice(0, FILE_NAME_MAX)
}
