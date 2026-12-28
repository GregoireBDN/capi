import { ApiProperty } from '@nestjs/swagger'
import { ForeignAmountDto } from '#/imports/dto/manual-match.dto'
import { CAPI_ONLY_ORIGINS, type CapiOnlyOrigin } from './comparison.types'

export class ComparedMonthDto {
  @ApiProperty({ type: String, example: '2026-12' })
  month!: string

  @ApiProperty({ type: 'integer', description: 'Operations on both sides.' })
  both!: number

  @ApiProperty({
    type: 'integer',
    description: 'Operations only the new source has: the import adds them.',
  })
  onlyInSource!: number

  @ApiProperty({
    type: 'integer',
    description: 'Operations only Capi has: kept as they are.',
  })
  onlyInCapi!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Signed cents: the balance known at the end of the month less what the account will add up to once confirmed. 0 when they agree, null when no balance is known.',
  })
  balanceGapCents!: number | null
}

export class OnlyInCapiDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: 'integer', description: 'Signed cents.' })
  amountCents!: number

  @ApiProperty({ type: String })
  label!: string

  @ApiProperty({
    enum: CAPI_ONLY_ORIGINS,
    enumName: 'CapiOnlyOrigin',
    description:
      '`imported`: another import brought it. `typed`: noted by hand. `captured`: caught on the phone.',
  })
  origin!: CapiOnlyOrigin

  @ApiProperty({
    type: ForeignAmountDto,
    nullable: true,
    description:
      'Captured in another currency: the amount as typed (`amountCents` is then 0).',
  })
  foreign!: ForeignAmountDto | null
}

/** An account beside its new source (#1526). */
export class SourceComparisonDto {
  @ApiProperty({
    type: [ComparedMonthDto],
    description: 'The months both sides cover, newest first.',
  })
  months!: ComparedMonthDto[]

  @ApiProperty({
    type: [OnlyInCapiDto],
    description: 'Listed to check, newest first; never changed by the import.',
  })
  onlyInCapi!: OnlyInCapiDto[]
}
