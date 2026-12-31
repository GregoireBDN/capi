import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'
import { IsOmittable } from '#/common/omittable'
import { LinkItemDto, LINKS_MAX, ReplaceSharesDto } from '#/owed'
import {
  FOLLOW_CADENCES,
  type FollowCadence,
  PREPAID_TERM_MAX_MONTHS,
  PREPAID_TERM_MIN_MONTHS,
} from '#/recurring'
import { UpdateTransactionDto } from '#/transactions'
import { MAX_ROW_ENTRIES } from './import-docs'

/** Bound on a repaid part: 10 000 000 000 € in cents. */
const MAX_REPAID_CENTS = 1_000_000_000_000

/** A share set in the same commit that a row repays. */
export class RepaidRowDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'The row whose share is repaid, shared by its own edit.',
  })
  @IsInt()
  @Min(0)
  @Max(MAX_ROW_ENTRIES)
  rowIndex!: number

  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  contactId!: string

  @ApiProperty({ type: 'integer', minimum: 1, description: 'Positive cents.' })
  @IsInt()
  @Min(1)
  @Max(MAX_REPAID_CENTS)
  amountCents!: number
}

/**
 * What the owner says of a row not written yet, each part as the transaction
 * editor takes it (`POST /transactions/{id}/edit`): a split, an
 * envelope and a receipt wait for the operation itself.
 */
export class ImportRowEditDto {
  @ApiProperty({ type: 'integer', minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(MAX_ROW_ENTRIES)
  rowIndex!: number

  @ApiPropertyOptional({
    type: UpdateTransactionDto,
    description:
      'Category, one-off flag, note and a transfer’s other account (`PATCH /transactions/{id}`).',
  })
  @IsOmittable()
  @IsObject()
  @ValidateNested()
  @Type(() => UpdateTransactionDto)
  changes?: UpdateTransactionDto

  @ApiPropertyOptional({
    type: ReplaceSharesDto,
    description:
      'Who owes the owner what on this expense (`PUT /transactions/{id}/shares`).',
  })
  @IsOmittable()
  @IsObject()
  @ValidateNested()
  @Type(() => ReplaceSharesDto)
  shares?: ReplaceSharesDto

  @ApiPropertyOptional({
    enum: FOLLOW_CADENCES,
    enumName: 'FollowCadence',
    description:
      'How often this expense comes back: its series becomes a confirmed subscription (#784).',
  })
  @IsOmittable()
  @IsIn(FOLLOW_CADENCES)
  recurringCadence?: FollowCadence

  @ApiPropertyOptional({
    type: 'integer',
    minimum: PREPAID_TERM_MIN_MONTHS,
    maximum: PREPAID_TERM_MAX_MONTHS,
    description:
      'Months this expense pays for, when it is not paid each month (#314).',
  })
  @IsOmittable()
  @IsInt()
  @Min(PREPAID_TERM_MIN_MONTHS)
  @Max(PREPAID_TERM_MAX_MONTHS)
  prepaidTermMonths?: number

  @ApiPropertyOptional({
    type: [LinkItemDto],
    description: 'What this transfer repays, among what is already owed.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(LINKS_MAX)
  @ValidateNested({ each: true })
  @Type(() => LinkItemDto)
  repays?: LinkItemDto[]

  @ApiPropertyOptional({
    type: [RepaidRowDto],
    description:
      'Shares this transfer repays on expenses of the same file, which have no id before the commit.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(LINKS_MAX)
  @ValidateNested({ each: true })
  @Type(() => RepaidRowDto)
  repaysRows?: RepaidRowDto[]
}
