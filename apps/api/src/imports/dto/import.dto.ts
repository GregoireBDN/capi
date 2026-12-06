import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator'
import { CalendarDate } from '#/investments/calendar-date'
import {
  IMPORT_SOURCES,
  type ImportSource,
  TRANSACTION_KINDS,
  type TransactionKind,
} from '#/database/schema/domain-enums'
import type { IssueCellField } from '#/imports/parsers/parsed-row'
import type { PreviewRowStatus } from '#/imports/preview/preview.types'

const ISSUE_CELL_FIELDS = [
  'date',
  'valueDate',
  'amount',
  'debit',
  'credit',
  'label',
  'balance',
] as const satisfies readonly IssueCellField[]

/** Sources that can be uploaded through `POST /imports/preview`. */
export const UPLOAD_SOURCES = [
  'cic_csv',
  'standard_csv',
  'csv_profile',
  'cic_pdf',
] as const satisfies readonly ImportSource[]
export type UploadSource = (typeof UPLOAD_SOURCES)[number]

export const IMPORT_STATUSES = ['pending', 'committed'] as const
export type ImportStatus = (typeof IMPORT_STATUSES)[number]

export const PREVIEW_ROW_STATUSES = [
  'new',
  'duplicate',
  'conflict',
] as const satisfies readonly PreviewRowStatus[]

export const CONFLICT_ACTIONS = ['import', 'skip'] as const
export type ConflictAction = (typeof CONFLICT_ACTIONS)[number]

/** Upper bound on the commit arrays (a 5 MB file holds far fewer rows). */
const MAX_ROW_ENTRIES = 100_000

const KIND_DOC = {
  enum: TRANSACTION_KINDS,
  enumName: 'TransactionKind',
} as const

// --- Upload ------------------------------------------------------------------

/** Documents the multipart body of `POST /imports/preview` (OpenAPI only). */
export class PreviewImportBodyDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description:
      'Bank export, at most 5 MB: the CIC CSV (Windows-1252), the standard cash format (docs/domain/import-formats.md) or a file of a saved import profile.',
  })
  file!: unknown

  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'Target account (checking or savings).',
  })
  accountId!: string

  @ApiPropertyOptional({
    enum: UPLOAD_SOURCES,
    enumName: 'ImportUploadSource',
    description:
      'Omitted: a PDF is read as a CIC statement (400 `Unrecognised PDF format` otherwise); a CSV is recognised from the header (a saved profile, the CIC export, the standard format; 400 `Unrecognised CSV format` otherwise).',
  })
  source?: UploadSource

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description: 'Read the file with this saved import profile.',
  })
  profileId?: string

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 0,
    description:
      "A statement PDF holding several accounts: the statement to read, its `index` from `POST /imports/identify` (#793). Omitted: the only one, or the only one of the account's kind.",
  })
  statement?: number
}

/** Validates the text fields of the multipart body. */
export class PreviewImportFieldsDto {
  @IsUUID()
  accountId!: string

  @IsOptional()
  @IsIn(UPLOAD_SOURCES)
  source?: UploadSource

  @IsOptional()
  @IsUUID()
  profileId?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  statement?: number
}

// --- Identify (#793) --------------------------------------------------------

export const IDENTIFIED_KINDS = [
  'bank_statement',
  'payslip',
  'unknown',
] as const
export type IdentifiedKind = (typeof IDENTIFIED_KINDS)[number]

export const ACCOUNT_MATCHES = ['number', 'kind'] as const
export type AccountMatch = (typeof ACCOUNT_MATCHES)[number]

export class IdentifyBodyDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'A PDF, at most 5 MB.',
  })
  file!: unknown
}

/** One account's statement in a bank statement PDF. */
export class IdentifiedStatementDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description:
      'Its position in the PDF: the `statement` field of the preview.',
  })
  index!: number

  @ApiProperty({
    enum: ['checking', 'savings'],
    enumName: 'StatementAccountKind',
  })
  accountKind!: 'checking' | 'savings'

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'The account it goes to: the one its number was imported into before, else the only bank account of its kind that has no number yet. Null: ask.',
  })
  accountId!: string | null

  @ApiProperty({
    enum: ACCOUNT_MATCHES,
    enumName: 'StatementAccountMatch',
    nullable: true,
    description: '`number`: sure; `kind`: a guess to show; null: no account.',
  })
  matchedBy!: AccountMatch | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  periodStart!: string | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  periodEnd!: string | null

  @ApiProperty({ type: 'integer' })
  rowCount!: number
}

export class IdentifiedDocumentDto {
  @ApiProperty({
    enum: IDENTIFIED_KINDS,
    enumName: 'IdentifiedDocumentKind',
    description:
      '`bank_statement` (a CIC statement), `payslip` (a payslip Capi reads) or `unknown`: Capi never guesses, the owner goes through Claude.',
  })
  kind!: IdentifiedKind

  @ApiProperty({
    type: [IdentifiedStatementDto],
    description: 'A bank statement: one per account it holds, in order.',
  })
  statements!: IdentifiedStatementDto[]
}

// --- Commit -----------------------------------------------------------------

export class ConflictResolutionDto {
  @ApiProperty({ type: 'integer', minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_ROW_ENTRIES)
  rowIndex!: number

  @ApiProperty({
    enum: CONFLICT_ACTIONS,
    enumName: 'ConflictAction',
    description:
      '`import` keeps the row as a separate transaction, `skip` leaves it out.',
  })
  @IsIn(CONFLICT_ACTIONS)
  action!: ConflictAction
}

export const EXPECTED_DECISIONS = ['end', 'keep', 'delete'] as const
export type ExpectedDecision = (typeof EXPECTED_DECISIONS)[number]

export class ExpectedDecisionDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description:
      'A missing expected charge of the preview (`missingExpected`).',
  })
  @IsUUID()
  transactionId!: string

  @ApiProperty({
    enum: EXPECTED_DECISIONS,
    enumName: 'ExpectedDecision',
    description:
      '`end` cancels the subscription from the occurrence’s day and deletes the charge, `keep` keeps it (flagged for review), `delete` deletes it.',
  })
  @IsIn(EXPECTED_DECISIONS)
  action!: ExpectedDecision
}

export class CategoryOverrideDto {
  @ApiProperty({ type: 'integer', minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_ROW_ENTRIES)
  rowIndex!: number

  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  categoryId!: string
}

export class CommitImportDto {
  @ApiPropertyOptional({
    type: [ConflictResolutionDto],
    description:
      'Decision for `conflict` rows. Conflicts without a decision are skipped.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROW_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => ConflictResolutionDto)
  conflictResolutions?: ConflictResolutionDto[]

  @ApiPropertyOptional({
    type: [CategoryOverrideDto],
    description:
      'Category chosen in the preview, replacing the proposed one (the row then leaves the review queue). Ignored for rows that are not imported.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROW_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => CategoryOverrideDto)
  categoryOverrides?: CategoryOverrideDto[]

  @ApiPropertyOptional({
    type: [ExpectedDecisionDto],
    description:
      'Decision for the missing expected charges (#661). Without one, a charge is kept and flagged for review.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROW_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => ExpectedDecisionDto)
  expectedDecisions?: ExpectedDecisionDto[]
}

// --- Fixing an unreadable line (#433) ----------------------------------------

/** Longest label typed for a line, as a read row's (`MAX_LABEL_LENGTH`). */
export const FIXED_LABEL_MAX = 500
/** Bound on a typed amount or balance: 10 000 000 000 € in cents. */
const MAX_FIXED_CENTS = 1_000_000_000_000

export class FixImportLineDto {
  @ApiProperty({ type: String, format: 'date', description: 'Booking date.' })
  @CalendarDate()
  bookingDate!: string

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @CalendarDate()
  valueDate?: string | null

  @ApiProperty({
    type: 'integer',
    description: 'Signed cents: negative = money out.',
  })
  @IsInt()
  @Min(-MAX_FIXED_CENTS)
  @Max(MAX_FIXED_CENTS)
  amountCents!: number

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    description: 'Running balance after the line, when the file gives one.',
  })
  @IsOptional()
  @IsInt()
  @Min(-MAX_FIXED_CENTS)
  @Max(MAX_FIXED_CENTS)
  balanceAfterCents?: number | null

  @ApiProperty({ type: String, maxLength: FIXED_LABEL_MAX })
  @IsString()
  @MaxLength(FIXED_LABEL_MAX)
  rawLabel!: string
}

// --- Responses --------------------------------------------------------------

export class ImportCountsDto {
  @ApiProperty({ type: 'integer', description: 'Parsed rows.' })
  rows!: number

  @ApiProperty({ type: 'integer', description: 'Rows classified as new.' })
  new!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Rows already stored. Once committed, also counts rows that another import stored in the meantime.',
  })
  duplicates!: number

  @ApiProperty({
    type: 'integer',
    description: 'Probable duplicates of a transaction from another source.',
  })
  conflicts!: number

  @ApiProperty({
    type: 'integer',
    description: 'Lines that could not be parsed.',
  })
  issues!: number

  @ApiProperty({
    type: 'integer',
    description: 'Transactions written (0 while pending).',
  })
  inserted!: number

  @ApiProperty({
    type: 'integer',
    description: 'Conflicts left out (0 while pending).',
  })
  skipped!: number
}

export class ImportSummaryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty({ type: String })
  accountName!: string

  @ApiProperty({ enum: IMPORT_SOURCES, enumName: 'ImportSource' })
  source!: ImportSource

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The import profile the file was read with (`csv_profile`).',
  })
  profileId!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Its name; null for other sources or once deleted.',
  })
  profileName!: string | null

  @ApiProperty({ type: String })
  fileName!: string

  @ApiProperty({
    enum: IMPORT_STATUSES,
    enumName: 'ImportStatus',
    description: '`pending`: previewed, nothing written yet.',
  })
  status!: ImportStatus

  @ApiProperty({ type: String, format: 'date', nullable: true })
  periodStart!: string | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  periodEnd!: string | null

  @ApiProperty({ type: ImportCountsDto })
  counts!: ImportCountsDto

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  committedAt!: Date | null
}

export class IssueCellDto {
  @ApiProperty({
    type: String,
    description: 'Header column of the cell; empty past the header’s end.',
  })
  column!: string

  @ApiProperty({ type: String, description: 'The cell as written.' })
  value!: string

  @ApiProperty({
    enum: ISSUE_CELL_FIELDS,
    enumName: 'IssueCellField',
    nullable: true,
    description:
      'The field the column is read as; null for a column the format ignores. Tells which cell made the line unreadable.',
  })
  field!: IssueCellField | null
}

export class IssueDraftDto {
  @ApiProperty({ type: String, format: 'date', nullable: true })
  bookingDate!: string | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  valueDate!: string | null

  @ApiProperty({ type: 'integer', nullable: true })
  amountCents!: number | null

  @ApiProperty({ type: 'integer', nullable: true })
  balanceAfterCents!: number | null

  @ApiProperty({ type: String, nullable: true })
  rawLabel!: string | null
}

export class ParseIssueDto {
  @ApiProperty({ type: 'integer', description: '1-based line in the file.' })
  lineNumber!: number

  @ApiProperty({
    type: String,
    description: 'Why the line was not read; names no cell.',
  })
  message!: string

  @ApiProperty({
    type: [IssueCellDto],
    nullable: true,
    description:
      'The line’s cells as written (#433); null when the line could not be split (an unclosed quote) or for previews made before.',
  })
  cells!: IssueCellDto[] | null

  @ApiProperty({
    type: IssueDraftDto,
    nullable: true,
    description:
      'What could be read from the line, to start the fix from; null when nothing could.',
  })
  draft!: IssueDraftDto | null
}

export class ContinuityGapDto {
  @ApiProperty({ type: 'integer' })
  lineNumber!: number

  @ApiProperty({
    type: 'integer',
    description: 'Balance the row should have had.',
  })
  expectedCents!: number

  @ApiProperty({ type: 'integer', description: 'Balance the file gives.' })
  actualCents!: number

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description:
      'Missing rows are between fromDate and toDate (inclusive); null for an opening mismatch.',
  })
  fromDate!: string | null

  @ApiProperty({ type: String, format: 'date' })
  toDate!: string
}

export class ContinuityReportDto {
  @ApiProperty({
    type: Boolean,
    description: 'False when no balance could be compared.',
  })
  checked!: boolean

  @ApiProperty({
    type: Boolean,
    description: 'No gap and no opening mismatch (meaningful when checked).',
  })
  ok!: boolean

  @ApiProperty({ enum: ['ascending', 'descending', 'unknown'] })
  order!: 'ascending' | 'descending' | 'unknown'

  @ApiProperty({ type: [ContinuityGapDto] })
  gaps!: ContinuityGapDto[]

  @ApiProperty({
    type: ContinuityGapDto,
    nullable: true,
    description:
      'The first balance of the file does not follow the balance already stored for the previous day.',
  })
  openingMismatch!: ContinuityGapDto | null
}

export class ExistingTransactionDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: 'integer' })
  amountCents!: number

  @ApiProperty({ type: String })
  rawLabel!: string
}

export class ExpectedChargeLinkDto {
  @ApiProperty({ type: String, format: 'uuid' })
  recurringItemId!: string

  @ApiProperty({ type: String, description: 'The subscription’s name.' })
  name!: string

  @ApiProperty({
    type: String,
    format: 'date',
    description: 'The occurrence’s day.',
  })
  on!: string
}

export class ManualExpenseMatchDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: 'integer', description: 'Signed cents.' })
  amountCents!: number

  @ApiProperty({ type: String })
  rawLabel!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({
    type: ExpectedChargeLinkDto,
    nullable: true,
    description:
      'An expected charge (#661): its subscription and occurrence. `amountCents` is the expected amount; a matched row carries the bank’s.',
  })
  expected!: ExpectedChargeLinkDto | null
}

export class ImportPreviewRowDto {
  @ApiProperty({
    type: 'integer',
    description: '0-based row index, referenced by the commit body.',
  })
  index!: number

  @ApiProperty({ type: 'integer' })
  lineNumber!: number

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: String, format: 'date', nullable: true })
  valueDate!: string | null

  @ApiProperty({ type: 'integer', description: 'Signed cents.' })
  amountCents!: number

  @ApiProperty({ type: 'integer', nullable: true })
  balanceAfterCents!: number | null

  @ApiProperty({ type: String })
  rawLabel!: string

  @ApiProperty({ type: String, nullable: true })
  merchant!: string | null

  @ApiProperty({ enum: PREVIEW_ROW_STATUSES, enumName: 'ImportRowStatus' })
  status!: PreviewRowStatus

  @ApiProperty({ type: String, nullable: true })
  conflictReason!: string | null

  @ApiProperty({
    type: ExistingTransactionDto,
    nullable: true,
    description:
      'The stored transaction this row duplicates or conflicts with, as it was when previewed.',
  })
  existing!: ExistingTransactionDto | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Proposed by the rules, or the category of the manual expense the row replaces; null when neither applies.',
  })
  categoryId!: string | null

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  ruleId!: string | null

  @ApiProperty(KIND_DOC)
  kind!: TransactionKind

  @ApiProperty({
    type: Boolean,
    description: 'No rule matched: the transaction goes to the review queue.',
  })
  needsReview!: boolean

  @ApiProperty({
    type: ManualExpenseMatchDto,
    nullable: true,
    description:
      'Expense noted by hand that this new row replaces on commit (same account and amount, booked a few days apart): the row keeps its category and note.',
  })
  manualMatch!: ManualExpenseMatchDto | null

  @ApiProperty({
    type: ParseIssueDto,
    nullable: true,
    description:
      'The unreadable line this row was typed in place of in the preview (#433), with its reason and cells; null for rows read from the file.',
  })
  fixedFrom!: ParseIssueDto | null
}

export class ImportPreviewDto {
  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Stored balance the file continues from.',
  })
  previousBalanceCents!: number | null

  @ApiProperty({ type: ContinuityReportDto })
  continuity!: ContinuityReportDto

  @ApiProperty({ type: [ParseIssueDto] })
  issues!: ParseIssueDto[]

  @ApiProperty({
    type: [String],
    description:
      'Header columns the file’s format does not read, by name: listed, never imported.',
  })
  ignoredColumns!: string[]

  @ApiProperty({ type: [ImportPreviewRowDto] })
  rows!: ImportPreviewRowDto[]

  @ApiProperty({
    type: [ManualExpenseMatchDto],
    description:
      'Expenses noted by hand in the file’s period that no row replaces: kept and flagged for review on commit.',
  })
  unmatchedManual!: ManualExpenseMatchDto[]

  @ApiProperty({
    type: [ManualExpenseMatchDto],
    description:
      'Expected charges (#661) whose day and window the file covers without their bank row: « résilié ? » (`expectedDecisions` on commit; kept and flagged for review by default).',
  })
  missingExpected!: ManualExpenseMatchDto[]
}

export class AlreadyImportedDto {
  @ApiProperty({ type: String, format: 'uuid' })
  importId!: string

  @ApiProperty({ type: String, format: 'date-time' })
  committedAt!: Date
}

export class ImportUndoImpactDto {
  @ApiProperty({
    type: 'integer',
    description:
      'Rows edited by hand that undoing deletes with their edits: filed by hand (not by a rule), kind changed, note, split, corrected amount or date, transfer link set by hand, one-off flag, prepaid subscription link. Absorbed rows are left out.',
  })
  editedCount!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Manual transactions absorbed by reconciliation: undoing puts them back as manual transactions.',
  })
  absorbedManualCount!: number
}

export class ImportDetailDto extends ImportSummaryDto {
  @ApiProperty({
    type: AlreadyImportedDto,
    nullable: true,
    description:
      'Another committed import of this account has the same file (same SHA-256).',
  })
  alreadyImported!: AlreadyImportedDto | null

  @ApiProperty({
    type: ImportPreviewDto,
    nullable: true,
    description: 'Rows to review; null once committed.',
  })
  preview!: ImportPreviewDto | null

  @ApiProperty({
    type: ImportUndoImpactDto,
    nullable: true,
    description:
      'What undoing a committed import deletes and puts back (#371); null while pending.',
  })
  undo!: ImportUndoImpactDto | null
}

export class DeleteImportResultDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    enum: ['discarded', 'undone'],
    description:
      '`discarded`: a pending preview was dropped. `undone`: a committed import and its transactions were deleted.',
  })
  result!: 'discarded' | 'undone'

  @ApiProperty({ type: 'integer' })
  removedTransactions!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Manual transactions absorbed by the undone import, put back as manual transactions (0 for a discarded preview).',
  })
  restoredManual!: number
}
