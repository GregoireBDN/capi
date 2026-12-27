import { ApiProperty } from '@nestjs/swagger'

export class YearAheadChargeDto {
  @ApiProperty({ type: String, format: 'uuid' })
  itemId!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: String, format: 'date' })
  date!: string

  @ApiProperty({
    type: 'integer',
    description:
      'The owner’s part of the renewal: its price less a contact’s share.',
  })
  amountCents!: number

  @ApiProperty({ type: 'integer', description: 'Months the renewal pays for.' })
  termMonths!: number

  @ApiProperty({ type: String })
  accountName!: string
}

export class YearAheadMonthDto {
  @ApiProperty({ type: String, example: '2027-03' })
  month!: string

  @ApiProperty({ type: 'integer' })
  totalCents!: number

  @ApiProperty({ type: [YearAheadChargeDto], description: 'Oldest first.' })
  charges!: YearAheadChargeDto[]
}

export class YearAheadDto {
  @ApiProperty({
    type: [YearAheadMonthDto],
    description: 'The 12 months after the current one, oldest first.',
  })
  months!: YearAheadMonthDto[]

  @ApiProperty({ type: 'integer', description: 'Sum of the 12 months.' })
  totalCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Renewals still to come this month, before the window: never in the total.',
  })
  restOfMonthCents!: number
}
