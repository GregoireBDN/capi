import { ApiProperty } from '@nestjs/swagger'
import { DATE_DOC } from './recurring-docs'

/** A series' charges and price runs, shown in an item's history. */
export class RecurringOccurrenceDto {
  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty(DATE_DOC)
  date!: string

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number
}

export class RecurringAmountRunDto {
  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number

  @ApiProperty({ ...DATE_DOC, description: 'First occurrence of the run.' })
  from!: string

  @ApiProperty({ ...DATE_DOC, description: 'Last occurrence of the run.' })
  to!: string

  @ApiProperty({ type: 'integer' })
  count!: number
}
