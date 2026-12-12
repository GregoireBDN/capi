import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'
import { DAY_PATTERN, MONTH_PATTERN } from '#/common/calendar'

/** Highest amount paid ahead for one charge: 1 000 000 €. */
const ADVANCE_MAX_CENTS = 100_000_000
/** Most charges one transfer pays ahead. */
const ADVANCE_ITEMS_MAX = 50

/**
 * A share paid ahead for a shared charge still expected (#1038, « réglé
 * d'avance »): it becomes the charge's repayment once the charge is booked.
 */
export class AdvanceDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The transfer it came with; null for « Réglé autrement ».',
  })
  transactionId!: string | null

  @ApiProperty({ type: String, format: 'date', example: '2026-12-12' })
  paidOn!: string
}

/** An advance with the charge it pays ahead. */
export class ChargeAdvanceDto extends AdvanceDto {
  @ApiProperty({ type: String, format: 'uuid' })
  recurringItemId!: string

  @ApiProperty({ type: String, description: 'The item’s name.' })
  name!: string

  @ApiProperty({ type: String, example: '2026-12' })
  month!: string
}

export class AdvanceItemDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'A confirmed recurring debit shared with a contact.',
  })
  @IsUUID()
  recurringItemId!: string

  @ApiProperty({
    type: String,
    example: '2026-12',
    description:
      'The month of the charge still expected: this month or a later one.',
  })
  @Matches(MONTH_PATTERN, { message: 'month must be YYYY-MM' })
  month!: string

  @ApiProperty({
    type: 'integer',
    description:
      'Paid ahead for it, positive cents, at most their share less what is already paid ahead.',
  })
  @IsInt()
  @Min(1)
  @Max(ADVANCE_MAX_CENTS)
  amountCents!: number
}

export class LinkAdvanceDto {
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'The incoming transfer. Omitted: « Réglé autrement », dated `paidOn`.',
  })
  @IsOptional()
  @IsUUID()
  transactionId?: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description: 'The part of a split transfer: required when it is split.',
  })
  @IsOptional()
  @IsUUID()
  splitId?: string

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description:
      'Day it was paid, never in the future: the transfer’s day when one is given, else today (Europe/Paris).',
  })
  @IsOptional()
  @Matches(DAY_PATTERN, { message: 'paidOn must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  paidOn?: string

  @ApiProperty({ type: [AdvanceItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(ADVANCE_ITEMS_MAX)
  @ValidateNested({ each: true })
  @Type(() => AdvanceItemDto)
  items!: AdvanceItemDto[]
}

export class LinkAdvanceResultDto {
  @ApiProperty({ type: [AdvanceDto] })
  advances!: AdvanceDto[]

  @ApiProperty({ type: 'integer', description: 'Paid ahead in all.' })
  linkedCents!: number
}
