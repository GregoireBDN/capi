import { ApiProperty } from '@nestjs/swagger'
import { IsInt, Max, Min } from 'class-validator'
import { SAVINGS_RATE_MAX_BPS } from '../savings-rates.schema'

export class SavingsRateDto {
  @ApiProperty({
    type: String,
    format: 'date',
    example: '2027-02-01',
    description: 'First day the rate applies.',
  })
  effectiveFrom!: string

  @ApiProperty({
    type: 'integer',
    example: 170,
    description: 'Yearly rate in basis points: 170 is 1.7 %.',
  })
  bps!: number
}

export class SetSavingsRateDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    maximum: SAVINGS_RATE_MAX_BPS,
    example: 170,
    description: 'Yearly rate in basis points: 170 is 1.7 %.',
  })
  @IsInt()
  @Min(0)
  @Max(SAVINGS_RATE_MAX_BPS)
  bps!: number
}

export class AccountInterestDto {
  @ApiProperty({ type: 'integer', example: 2027 })
  year!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'The rate that applies today, in basis points; null without one.',
  })
  currentBps!: number | null

  @ApiProperty({
    type: [SavingsRateDto],
    description: 'Every rate typed, the latest first, those to come included.',
  })
  rates!: SavingsRateDto[]

  @ApiProperty({
    type: 'integer',
    description:
      'Interest of the half-months of the year already over, in cents, before tax.',
  })
  earnedCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Interest until 31 December, in cents, if the balance stays and the rates are those typed.',
  })
  upcomingCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Paid on 31 December, in cents: earned + upcoming.',
  })
  totalCents!: number

  @ApiProperty({ type: String, format: 'date', example: '2027-12-31' })
  paidOn!: string
}
