import { ApiProperty } from '@nestjs/swagger'

/** One month of the top of Relevés (#1650). */
export class StatementMonthDto {
  @ApiProperty({ type: String, example: '2026-11', description: 'YYYY-MM.' })
  month!: string

  @ApiProperty({
    type: Number,
    example: 38,
    description: 'Operations the bank booked that month, every account.',
  })
  operations!: number
}

/** The bank's operations over a year (`GET /coverage/statements`). */
export class StatementYearDto {
  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    example: '2026-12-20',
    description:
      'Day of the latest operation the bank booked, never after today in Europe/Paris. Null without any; operations entered by hand do not count.',
  })
  lastOperation!: string | null

  @ApiProperty({
    type: [StatementMonthDto],
    description:
      'The last twelve months up to the current one, oldest first, each of them present.',
  })
  months!: StatementMonthDto[]
}
