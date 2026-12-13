import { ApiProperty } from '@nestjs/swagger'
import { CreateDebtDto } from './owed.dto'

/**
 * « Quelqu’un a payé pour moi » every month (#1027): the debt of
 * `bookingDate`, then the same each month on that day (the 31st: the last
 * day of every month). Unlike a one-off, `bookingDate` may be up to 12
 * months ahead (#1036): nothing is written before it.
 */
export class CreateContactChargeDto extends CreateDebtDto {}

/** A charge a contact pays every month, of which the owner owes his part. */
export class ContactChargeDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({
    type: 'integer',
    description: 'What she pays, positive cents.',
  })
  billCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'The owner’s part, positive cents.',
  })
  partCents!: number

  @ApiProperty({ type: 'integer', minimum: 1, maximum: 31 })
  dayOfMonth!: number

  @ApiProperty({ type: String, format: 'date' })
  startsOn!: string

  @ApiProperty({ type: String, format: 'date', nullable: true })
  endedOn!: string | null
}
