import { ApiProperty } from '@nestjs/swagger'
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator'
import { PERIOD_STATUSES, type PeriodStatus } from '#/coverage'
import { MAX_AMOUNT_CENTS } from '#/savings'

/** At most this many ids in a saved order. */
export const RESERVES_ORDER_MAX = 200

/* ============================================================================
 * BODIES
 * ========================================================================= */

export class SetReservesOrderDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    maxItems: RESERVES_ORDER_MAX,
    description:
      'Active envelopes in the order the plan fills them (first = filled first). Envelopes left out come after, by due date.',
  })
  @IsArray()
  @ArrayMaxSize(RESERVES_ORDER_MAX)
  @IsUUID('all', { each: true })
  envelopeIds!: string[]
}

export class SetReservesCushionDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The envelope that is the safety cushion, null for none.',
  })
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  envelopeId!: string | null
}

export class SetReserveAllocationDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  envelopeId!: string

  @ApiProperty({
    type: 'integer',
    nullable: true,
    minimum: 0,
    maximum: MAX_AMOUNT_CENTS,
    description:
      'What this reserve gets each month before the waterfall, in cents; null or 0 takes its share away.',
  })
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT_CENTS)
  monthlyCents!: number | null
}

/* ============================================================================
 * RESPONSES
 * ========================================================================= */

export class ReserveDto {
  @ApiProperty({ type: String, format: 'uuid' })
  envelopeId!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: String, nullable: true })
  icon!: string | null

  @ApiProperty({ type: String, nullable: true })
  color!: string | null

  @ApiProperty({ type: 'integer', description: 'Its rank, 1 = filled first.' })
  rank!: number

  @ApiProperty({ type: 'integer', description: 'What it holds now.' })
  totalCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Its own share of each month (« Répartition »), paid before the waterfall; null = none.',
  })
  monthlyCents!: number | null

  @ApiProperty({
    type: Boolean,
    description:
      'The share is one the owner set; false = none, or the default share of a dated reserve (what it needs each month to be full by its due month).',
  })
  shareIsOwn!: boolean

  @ApiProperty({
    type: 'integer',
    description:
      'What the plan gives it next month: its share, then what flows down to it.',
  })
  plannedCents!: number

  @ApiProperty({ type: 'integer', nullable: true })
  targetCents!: number | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  dueDate!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Still missing to its target; null without a target.',
  })
  remainingCents!: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Months of the plan until it is full (0 = full now); null = never at this pace (no target, no monthly amount, or past 10 years).',
  })
  monthsToFull!: number | null

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2027-03',
    description: 'Month it will be full by (`YYYY-MM`), null = never.',
  })
  fullMonth!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'It will be full after its due date (or never, with one).',
  })
  late!: boolean
}

export class ReservesMonthDto {
  @ApiProperty({ type: String, example: '2026-12' })
  month!: string

  @ApiProperty({
    type: 'integer',
    description:
      'Income − expenses of the month (transfers between own accounts excluded), as far as the data goes.',
  })
  savedCents!: number

  @ApiProperty({ enum: PERIOD_STATUSES, enumName: 'PeriodStatus' })
  status!: PeriodStatus

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Last known day when the month is partial.',
  })
  throughDay!: number | null
}

export class ReservesMovedDto {
  @ApiProperty({ type: String, example: '2026-11' })
  month!: string

  @ApiProperty({
    type: 'integer',
    description:
      'Net amount moved to savings and investment accounts that month (« mis de côté »).',
  })
  movedCents!: number
}

export const MONTHLY_SOURCES = ['target', 'lastMonth', 'average'] as const
export type MonthlySource = (typeof MONTHLY_SOURCES)[number]

export class ReservesHistoryMonthDto {
  @ApiProperty({ type: String, example: '2026-11' })
  month!: string

  @ApiProperty({ type: 'integer' })
  savedCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Net amount moved to savings and investment accounts (« mis de côté »), what the plan is measured against (#1075).',
  })
  movedCents!: number

  @ApiProperty({ type: Boolean, description: 'The data covers the month.' })
  complete!: boolean
}

export class ReservesDto {
  @ApiProperty({ type: String, example: '2026-12' })
  currentMonth!: string

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'What the plan puts aside each month: the owner’s amount, else what was moved to savings in the last complete month, else the average savings (one-offs excluded) of the last full months, each only when positive; null when none is.',
  })
  monthlyCents!: number | null

  @ApiProperty({
    type: Boolean,
    description: 'The monthly amount is the target the owner set.',
  })
  monthlyIsTarget!: boolean

  @ApiProperty({
    enum: MONTHLY_SOURCES,
    enumName: 'ReservesMonthlySource',
    nullable: true,
    description: 'Where the monthly amount comes from; null without one.',
  })
  monthlySource!: MonthlySource | null

  @ApiProperty({
    type: ReservesMovedDto,
    nullable: true,
    description: 'The last complete month’s « mis de côté »; null without one.',
  })
  lastMoved!: ReservesMovedDto | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Average savings of the last full months, one-offs excluded.',
  })
  averageSavingsCents!: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Average expenses of the last full months, positive (what a month of cushion is).',
  })
  averageExpenseCents!: number | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Share of income saved over the last full months (0.18 = 18 %).',
  })
  averageSavingsRate!: number | null

  @ApiProperty({
    type: 'integer',
    description: 'Sum of the reserves’ own shares (« Répartition »).',
  })
  allocatedCents!: number

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  cushionEnvelopeId!: string | null

  @ApiProperty({
    type: ReservesMonthDto,
    description:
      'The month shown (« Ce mois »): the last complete one, else the month the data stops in.',
  })
  thisMonth!: ReservesMonthDto

  @ApiProperty({
    type: 'integer',
    description:
      'Complete months in a row, back from the last one, that moved at least the monthly amount to savings.',
  })
  streak!: number

  @ApiProperty({
    type: [ReservesHistoryMonthDto],
    description: 'The last 12 months, the current one last.',
  })
  history!: ReservesHistoryMonthDto[]

  @ApiProperty({ type: [ReserveDto] })
  reserves!: ReserveDto[]
}
