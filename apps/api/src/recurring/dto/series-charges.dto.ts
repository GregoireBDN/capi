import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsISO8601,
  IsInt,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'
import { RecurringItemDto, RecurringOccurrenceDto } from './recurring.dto'

/*
 * « Catégorie Abonnements, pas suivis » (#784) and joining a charge whose
 * label lost its merchant to a subscription's series (#938).
 */

const DATE_DOC = {
  type: String,
  format: 'date',
  example: '2026-11-06',
} as const

/** Most bank rows one « C'est … » joins to a series at once (#938). */
const SERIES_CHARGES_MAX = 24

export class SeriesChargeDto {
  @ApiProperty({ ...DATE_DOC, description: 'The occurrence it stood for.' })
  @IsISO8601({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  on!: string

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  @IsInt()
  @Min(1)
  @Max(100_000_000)
  amountCents!: number
}

export class AttachChargesDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    minItems: 1,
    maxItems: SERIES_CHARGES_MAX,
    description:
      'Bank rows (expenses) of the item’s account whose label lost its merchant.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(SERIES_CHARGES_MAX)
  @IsUUID('all', { each: true })
  transactionIds!: string[]
}

export class DetachChargesDto extends AttachChargesDto {
  @ApiProperty({
    type: [SeriesChargeDto],
    maxItems: SERIES_CHARGES_MAX,
    description:
      'Expected charges the attach absorbed (`absorbed` of its answer), put back.',
  })
  @IsArray()
  @ArrayMaxSize(SERIES_CHARGES_MAX)
  @ValidateNested({ each: true })
  @Type(() => SeriesChargeDto)
  restore!: SeriesChargeDto[]
}

/**
 * An expense filed under « Abonnements » whose series Capi does not follow
 * (#784): offered on the Abonnements page with ✓ / ✕.
 */
export class UnfollowedExpenseDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'Its latest charge.',
  })
  transactionId!: string

  @ApiProperty({ type: String, description: 'Merchant, or the label.' })
  name!: string

  @ApiProperty({
    type: 'integer',
    description: 'Amount of the latest charge, positive cents.',
  })
  amountCents!: number

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: String, description: 'The bank label, in full.' })
  rawLabel!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty({ type: String })
  accountName!: string

  @ApiProperty({
    type: () => UnfollowedLookAlikeDto,
    nullable: true,
    description:
      'The followed subscription it probably is (#938): same account, same amount, charged within 5 days of its usual day.',
  })
  looksLike!: UnfollowedLookAlikeDto | null

  @ApiProperty({
    type: [RecurringOccurrenceDto],
    description:
      'The charges of its own series (this one included), newest first, at most 6.',
  })
  occurrences!: RecurringOccurrenceDto[]
}

export class UnfollowedLookAlikeDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: 'integer', description: 'Its price, positive cents.' })
  amountCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Day of the month it is usually charged.',
  })
  day!: number

  @ApiProperty({ type: String, nullable: true })
  categoryColor!: string | null
}

export class AttachChargesResultDto {
  @ApiProperty({ type: RecurringItemDto })
  item!: RecurringItemDto

  @ApiProperty({
    type: [SeriesChargeDto],
    description:
      'Its expected charges (« Prévu ») the rows replaced, for an undo.',
  })
  absorbed!: SeriesChargeDto[]
}
