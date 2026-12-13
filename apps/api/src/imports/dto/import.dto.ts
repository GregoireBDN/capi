import { ApiProperty } from '@nestjs/swagger'
import {
  IMPORT_SOURCES,
  type ImportSource,
  type TransactionKind,
} from '#/database/schema/domain-enums'
import type { IssueCellField } from '#/common/files/parse-issue'
import type { PreviewRowStatus } from '#/imports/preview/preview.types'

import {
  ISSUE_CELL_FIELDS,
  IMPORT_STATUSES,
  PREVIEW_ROW_STATUSES,
  KIND_DOC,
  type ImportStatus,
} from './import-docs'

export {
  UPLOAD_SOURCES,
  IMPORT_STATUSES,
  PREVIEW_ROW_STATUSES,
  CONFLICT_ACTIONS,
  type UploadSource,
  type ImportStatus,
  type ConflictAction,
} from './import-docs'
export * from './import-requests.dto'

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
