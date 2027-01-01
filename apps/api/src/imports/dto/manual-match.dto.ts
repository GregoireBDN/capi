import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

/** A manual transaction in an import preview (#137, #661, #1019). */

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

export const MATCH_REASONS = ['exact', 'close', 'foreign', 'expected'] as const

export class ForeignAmountDto {
  @ApiProperty({
    type: String,
    description: 'The amount as typed, signed, exact decimal (`-18.990`).',
  })
  amount!: string

  @ApiProperty({ type: String, description: 'ISO 4217 code, never EUR.' })
  currency!: string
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

  @ApiPropertyOptional({
    enum: MATCH_REASONS,
    enumName: 'ManualMatchReason',
    nullable: true,
    description:
      'Why the row replaces it (#1019), on a row’s `manualMatch` only: `exact` (same amount), `close` (a captured payment of the same merchant, close amount: a tip), `foreign` (captured in another currency, same merchant: the bank’s euros win), `expected` (an expected charge). Null elsewhere and on older previews.',
  })
  reason?: (typeof MATCH_REASONS)[number] | null

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Captured on the phone (#1017).',
  })
  captured?: boolean

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'A captured payment the file covers without its bank row (#1865), on `unmatchedManual` only: maybe declined, so the preview asks « Garder » or « Supprimer » (`declinedDecisions` on commit). False once the owner kept it.',
  })
  maybeDeclined?: boolean

  @ApiPropertyOptional({
    type: ForeignAmountDto,
    nullable: true,
    description:
      'Captured in another currency: the amount as typed (`amountCents` is then 0).',
  })
  foreign?: ForeignAmountDto | null
}
