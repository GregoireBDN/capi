import { ApiProperty } from '@nestjs/swagger'
import { ArrayMaxSize, IsArray, IsUUID, ValidateIf } from 'class-validator'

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

export class ReservesDto {
  @ApiProperty({ type: String, example: '2026-12' })
  currentMonth!: string

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'What the plan puts aside each month: the monthly savings target, else the average savings (one-offs excluded) of the last full months; null when neither is known.',
  })
  monthlyCents!: number | null

  @ApiProperty({
    type: Boolean,
    description: 'The monthly amount is the target the owner set.',
  })
  monthlyIsTarget!: boolean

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

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  cushionEnvelopeId!: string | null

  @ApiProperty({ type: [ReserveDto] })
  reserves!: ReserveDto[]
}
