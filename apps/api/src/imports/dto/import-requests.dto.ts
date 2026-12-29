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
import { CalendarDate } from '#/common/calendar-date'

import {
  UPLOAD_SOURCES,
  CONFLICT_ACTIONS,
  MAX_ROW_ENTRIES,
  type ConflictAction,
  type UploadSource,
} from './import-docs'

/** Documents the multipart body of `POST /imports/preview` (OpenAPI only). */
export class PreviewImportBodyDto {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description:
      'Bank export, at most 5 MB: the CIC CSV (Windows-1252), the standard cash format (docs/domain/import-formats.md), the CSV of BNP Paribas, LCL or Trade Republic, or a file of a saved import profile.',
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
      'Omitted: a PDF is read as a CIC statement (400 `Unrecognised PDF format` otherwise); a CSV is recognised from the header (a saved profile, the CIC export, the standard format) or, for BNP Paribas, LCL and Trade Republic, its layout (400 `Unrecognised CSV format` otherwise).',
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

const IDENTIFIED_KINDS = ['bank_statement', 'payslip', 'unknown'] as const
export type IdentifiedKind = (typeof IDENTIFIED_KINDS)[number]

const ACCOUNT_MATCHES = ['number', 'kind'] as const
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

export class PrintedReceiptDto {
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    description: 'The total it prints, in cents, without a sign.',
  })
  amountCents!: number

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'The first day it prints, YYYY-MM-DD; null when none is read.',
  })
  day!: string | null
}

export class IdentifiedDocumentDto {
  @ApiProperty({
    enum: IDENTIFIED_KINDS,
    enumName: 'IdentifiedDocumentKind',
    description:
      '`bank_statement` (a CIC statement), `payslip` (a payslip Capi reads) or `unknown`: Capi never guesses, the owner goes through Claude.',
  })
  kind!: IdentifiedKind

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'With `unknown`: the PDF opens with a password only, nobody can read it here (#1640).',
  })
  locked?: boolean

  @ApiPropertyOptional({
    type: PrintedReceiptDto,
    description:
      'With `unknown`: what a receipt or an invoice prints (#1640), when the line of its total is found; never guessed.',
  })
  receipt?: PrintedReceiptDto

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

const EXPECTED_DECISIONS = ['end', 'keep', 'delete'] as const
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

  @ApiPropertyOptional({
    type: 'integer',
    isArray: true,
    description:
      'Rows whose match with a manual transaction (`manualMatch`) the owner undid in the preview (#1019): the row is imported on its own, and that manual transaction is matched with no other row (it stays, flagged for review when the file covers its day).',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROW_ENTRIES)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(MAX_ROW_ENTRIES, { each: true })
  unlinkedRows?: number[]
}

// --- Fixing an unreadable line (#433) ----------------------------------------

/** Longest label typed for a line, as a read row's (`MAX_LABEL_LENGTH`). */
const FIXED_LABEL_MAX = 500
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
