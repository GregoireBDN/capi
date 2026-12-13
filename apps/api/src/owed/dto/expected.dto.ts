import { ApiProperty } from '@nestjs/swagger'
import type { SelectCategory } from '#/database/schema'
import { AdvanceDto } from './advance.dto'

const DATE_DOC = {
  type: String,
  format: 'date',
  example: '2026-11-13',
} as const
const CENTS = (description: string) =>
  ({ type: 'integer', description }) as const

export const EXPECTED_REPAYMENT_STATUSES = [
  'expected',
  'partial',
  'received',
] as const
export type ExpectedRepaymentStatus =
  (typeof EXPECTED_REPAYMENT_STATUSES)[number]

export class ExpectedRepaymentDto {
  @ApiProperty({ type: String, format: 'uuid' })
  recurringItemId!: string

  @ApiProperty({ type: String, description: 'The recurring item’s name.' })
  name!: string

  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty(CENTS('Their share of this month’s charge.'))
  expectedCents!: number

  @ApiProperty(CENTS('Repaid so far on it.'))
  receivedCents!: number

  @ApiProperty({
    ...DATE_DOC,
    description:
      'Day it is expected: the contact’s usual day, else the month end.',
  })
  date!: string

  @ApiProperty({
    enum: EXPECTED_REPAYMENT_STATUSES,
    enumName: 'ExpectedRepaymentStatus',
  })
  status!: ExpectedRepaymentStatus

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The receivable of the charge, once booked.',
  })
  receivableId!: string | null

  @ApiProperty({
    type: String,
    example: '2026-12',
    description: 'The charge’s month.',
  })
  month!: string

  @ApiProperty({ type: String, nullable: true })
  categoryColor!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Icon of the charge’s category (a Lucide icon name).',
  })
  categoryIcon!: SelectCategory['icon']

  @ApiProperty({
    type: [AdvanceDto],
    description:
      'Paid ahead while the charge is not booked yet (#1038), counted in `receivedCents`.',
  })
  advances!: AdvanceDto[]
}

/** Money in from a person, linked to nothing yet, that can pay ahead. */
export class PayAheadMoneyInDto {
  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty({ type: String, format: 'date', example: '2026-12-12' })
  bookingDate!: string

  @ApiProperty({ type: String, description: 'Merchant, else bank label.' })
  label!: string

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number
}

/**
 * « Régler d'avance » on a person's page (#1070): their shared charges not
 * booked yet, this month and next, and their recent money in to link.
 */
export class PayAheadOptionsDto {
  @ApiProperty({ type: [ExpectedRepaymentDto] })
  charges!: ExpectedRepaymentDto[]

  @ApiProperty({
    type: [PayAheadMoneyInDto],
    description:
      'Money in of the last 60 days whose label matches their bank words, linked to nothing, newest first (at most 5).',
  })
  moneyIn!: PayAheadMoneyInDto[]
}
