import { applyDecorators } from '@nestjs/common'
import { ApiProperty } from '@nestjs/swagger'
import { IsInt, Max, Min } from 'class-validator'
import { CalendarDate } from '#/common/calendar-date'

/** An integer amount of cents, at least `minimum`. */
export const Cents = (minimum?: number) =>
  applyDecorators(
    IsInt(),
    Min(minimum ?? -Number.MAX_SAFE_INTEGER),
    Max(Number.MAX_SAFE_INTEGER),
  )

export class InvestedBaseDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'Invested in the account up to `on`, in cents.',
  })
  amountCents!: number

  @ApiProperty({ type: String, format: 'date' })
  on!: string
}

export class SetInvestedBaseDto {
  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'What was invested in the account up to `on`, in cents.',
  })
  @Cents(0)
  amountCents!: number

  @ApiProperty({
    type: String,
    format: 'date',
    description:
      'Last day the amount covers (`YYYY-MM-DD`, not after today in Europe/Paris): the transfers linked to the account after it add on top.',
    example: '2026-10-31',
  })
  @CalendarDate()
  on!: string
}

/** What an account's invested amount is, with or without a new base. */
export class InvestedFiguresDto {
  @ApiProperty({ type: InvestedBaseDto, nullable: true })
  investedBase!: InvestedBaseDto | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Latest value; null without one.',
  })
  valueCents!: number | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  valueDate!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Invested amount (null when unknown).',
  })
  contributionsCents!: number | null

  @ApiProperty({
    enum: ['links', 'typed', 'base', 'coins', 'lines'],
    enumName: 'ContributionsSource',
    nullable: true,
  })
  contributionsSource!: 'links' | 'typed' | 'base' | 'coins' | 'lines' | null

  @ApiProperty({ type: 'integer', nullable: true })
  gainCents!: number | null

  @ApiProperty({ type: Number, nullable: true })
  returnRate!: number | null

  @ApiProperty({
    type: 'integer',
    description: 'Transfers linked after the base.',
  })
  linkedTransfersCount!: number

  @ApiProperty({
    type: 'integer',
    description: 'Linked transfers of unknown amount, left out.',
  })
  unknownCostCount!: number
}

export class InvestedBasePreviewDto {
  @ApiProperty({ type: InvestedFiguresDto })
  current!: InvestedFiguresDto

  @ApiProperty({
    type: InvestedFiguresDto,
    description: 'The same figures once the base is saved.',
  })
  next!: InvestedFiguresDto
}

/** Whether an account's latest value is an estimated month end (#939). */
export class ValueEstimateDto {
  @ApiProperty({
    type: Boolean,
    description:
      'The latest value is an estimated month end (#939: no statement came, grown from the last known value), shown « estimé ».',
  })
  valueEstimated!: boolean
}
