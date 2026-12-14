import {
  ApiProperty,
  type ApiPropertyOptions,
  getSchemaPath,
} from '@nestjs/swagger'
import {
  RECURRING_DIRECTIONS,
  type RecurringDirection,
} from '#/database/schema/domain-enums'

/**
 * Who a recurring item is shared with, and how (#359): the shape of the
 * recurring domain's `RecurringShareInfoDto`, which money owed names by its
 * schema (#1150).
 */
export interface RecurringShareInfo {
  contactId: string
  contactName: string
  bps: number | null
  amountCents: number | null
  from: string
}

/** `RecurringShareInfoDto`, by its schema name (nullable, as an object). */
const RECURRING_SHARE_DOC = {
  type: 'object',
  nullable: true,
  allOf: [{ $ref: getSchemaPath('RecurringShareInfoDto') }],
} as ApiPropertyOptions

/**
 * A recurring item shared with a contact, on their page (#987), or a charge
 * she pays every month of which the owner owes his part (#1027).
 */
export class ContactSharedItemDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'The shared recurring item; null for a monthly charge she pays.',
  })
  recurringItemId!: string | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'The charge she pays every month (#1027), its debt written on `dayOfMonth`; null for a shared recurring item.',
  })
  contactChargeId!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: 31,
    description: 'Day of the month of a charge she pays (31: the last day).',
  })
  dayOfMonth!: number | null

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description:
      'First debt day of a charge she pays that has not started yet (#1036: « à partir du 01/01 »); null once started, and for a shared recurring item.',
  })
  startsOn!: string | null

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({
    enum: RECURRING_DIRECTIONS,
    enumName: 'RecurringDirection',
    description:
      '`debit`: they pay the owner back their part; `credit`: the owner owes them his part (a shared income, #950, or a charge she pays, #1027).',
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

  @ApiProperty(RECURRING_SHARE_DOC)
  share!: RecurringShareInfo | null
}
