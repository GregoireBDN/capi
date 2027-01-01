import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'
import {
  CONFLICT_ACTIONS,
  type ConflictAction,
  MAX_ROW_ENTRIES,
} from './import-docs'
import { ImportRowEditDto } from './row-edit.dto'

/**
 * The body of `POST /imports/{id}/commit`. Not re-exported by `import.dto`:
 * a row's edit takes the transactions' and money owed's own bodies, which
 * the domain's facade must not load.
 */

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

const DECLINED_DECISIONS = ['keep', 'delete'] as const
type DeclinedDecision = (typeof DECLINED_DECISIONS)[number]

export class DeclinedDecisionDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description:
      'A maybe declined payment of the preview (`unmatchedManual`, `maybeDeclined`).',
  })
  @IsUUID()
  transactionId!: string

  @ApiProperty({
    enum: DECLINED_DECISIONS,
    enumName: 'DeclinedDecision',
    description:
      '`keep` keeps it and never asks again, `delete` deletes it (kept when a share of it was already repaid).',
  })
  @IsIn(DECLINED_DECISIONS)
  action!: DeclinedDecision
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
    type: [DeclinedDecisionDto],
    description:
      'Decision for the maybe declined payments (#1865). Without one, a payment is kept and asked about in « Paiements notés ».',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROW_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => DeclinedDecisionDto)
  declinedDecisions?: DeclinedDecisionDto[]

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

  @ApiPropertyOptional({
    type: [ImportRowEditDto],
    description:
      'What the owner said of the rows before confirming (#1833): a repayment, a subscription, a shared expense, a transfer to or from another account, a one-off. Applied with the rows, all or nothing; ignored for rows that are not imported. Session only.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ROW_ENTRIES)
  @ValidateNested({ each: true })
  @Type(() => ImportRowEditDto)
  rowEdits?: ImportRowEditDto[]
}
