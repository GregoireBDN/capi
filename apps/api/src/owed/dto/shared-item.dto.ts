import { ApiProperty } from '@nestjs/swagger'
import {
  RECURRING_DIRECTIONS,
  type RecurringDirection,
} from '#/database/schema/domain-enums'

/** Who a recurring item is shared with, and how (#359). */
export class RecurringShareInfoDto {
  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({ type: 'integer', nullable: true })
  bps!: number | null

  @ApiProperty({ type: 'integer', nullable: true })
  amountCents!: number | null

  @ApiProperty({ type: String, format: 'date', example: '2026-11-13' })
  from!: string
}

/** A recurring item shared with a contact, on their page (#987). */
export class ContactSharedItemDto {
  @ApiProperty({ type: String, format: 'uuid' })
  recurringItemId!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({
    enum: RECURRING_DIRECTIONS,
    enumName: 'RecurringDirection',
    description:
      '`debit`: they pay the owner back their part; `credit` (#950): the owner passes their part on.',
  })
  direction!: RecurringDirection

  @ApiProperty({ type: String, nullable: true })
  categoryColor!: string | null

  @ApiProperty({
    type: 'integer',
    description:
      'Their part as a monthly figure, in cents (one charge spread over the cadence or prepaid term).',
  })
  monthlyCents!: number

  @ApiProperty({ type: RecurringShareInfoDto })
  share!: RecurringShareInfoDto
}
