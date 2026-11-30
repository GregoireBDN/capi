import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsInt, IsOptional, Max, Min } from 'class-validator'
import {
  CATEGORY_ICON_DOC,
  type CategoryIcon,
} from '#/categories/category-icons'
import { PERIOD_STATUSES, type PeriodStatus } from '#/coverage/period'

/** Categories listed by cost, the rest summed in `otherCents`. */
export const YEAR_TOP_CATEGORIES = 5

/* ============================================================================
 * QUERY
 * ========================================================================= */

export class YearReviewQueryDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 2000,
    maximum: 2099,
    example: 2026,
    description:
      'Calendar year. Default: the current year in Europe/Paris when it has data, else the year the data stops in.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2099)
  year?: number
}

/* ============================================================================
 * RESPONSE
 * ========================================================================= */

export class YearPeriodDto {
  @ApiProperty({ type: 'integer', example: 2026 })
  year!: number

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description:
      'Latest day with data overall (see `GET /coverage`), never after today in Europe/Paris.',
  })
  dataUntil!: string | null

  @ApiProperty({
    enum: PERIOD_STATUSES,
    enumName: 'PeriodStatus',
    description:
      '`complete`: the data reaches 31 December. `partial`: it stops inside the year, known up to `until`, and the year before is compared up to the same day. `empty`: no data in the year.',
  })
  status!: PeriodStatus

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Last day the figures go up to; null when `empty`.',
  })
  until!: string | null

  @ApiProperty({ type: 'integer', example: 2025 })
  previousYear!: number

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description:
      'Last day of the previous year taken in the comparison: the same day when `partial`, 31 December when `complete`, null when `empty`.',
  })
  previousUntil!: string | null

  @ApiProperty({ type: 'integer', example: 2026 })
  defaultYear!: number
}

export class YearFlowDto {
  @ApiProperty({ type: 'integer', description: 'Income, positive cents.' })
  incomeCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Expenses, negative cents (refunds net them).',
  })
  expenseCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'incomeCents + expenseCents: what was kept. Transfers between own accounts never count.',
  })
  savedCents!: number

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'savedCents / incomeCents, null without income.',
  })
  savingsRate!: number | null
}

export class YearMonthDto {
  @ApiProperty({ type: String, example: '2026-11', description: 'YYYY-MM.' })
  month!: string

  @ApiProperty({
    enum: PERIOD_STATUSES,
    enumName: 'PeriodStatus',
    description: 'As `GET /coverage`: an `empty` month has no figures.',
  })
  status!: PeriodStatus

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Day the figures go up to when `partial`.',
  })
  throughDay!: number | null

  @ApiProperty({ type: 'integer' })
  incomeCents!: number

  @ApiProperty({ type: 'integer', description: 'Negative cents.' })
  expenseCents!: number

  @ApiProperty({ type: 'integer' })
  savedCents!: number
}

export class YearCategoryDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Null for the expenses without a category.',
  })
  categoryId!: string | null

  @ApiProperty({ type: String, nullable: true })
  slug!: string | null

  @ApiProperty({ type: String, nullable: true })
  name!: string | null

  @ApiProperty({ type: String, nullable: true })
  color!: string | null

  @ApiProperty(CATEGORY_ICON_DOC)
  icon!: CategoryIcon | null

  @ApiProperty({
    type: 'integer',
    description: 'Spent over the year up to `until`, positive cents.',
  })
  spentCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Spent over the previous year up to `previousUntil` (like for like), positive cents.',
  })
  previousSpentCents!: number

  @ApiProperty({ type: 'integer', description: 'spent − previousSpent.' })
  deltaCents!: number
}

export class YearNetWorthDto {
  @ApiProperty({
    type: String,
    format: 'date',
    description: 'The last day of the year before (the start of the year).',
  })
  startDate!: string

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Net worth then, null when no account had a balance.',
  })
  startCents!: number | null

  @ApiProperty({
    type: String,
    format: 'date',
    description: 'Today in Europe/Paris, or 31 December for a past year.',
  })
  endDate!: string

  @ApiProperty({ type: 'integer', nullable: true })
  endCents!: number | null
}

export class YearRecurringDto {
  @ApiProperty({
    type: 'integer',
    description:
      'Yearly cost of the active confirmed debits (the owner’s part), as `GET /recurring/summary`.',
  })
  yearlyCents!: number

  @ApiProperty({ type: 'integer' })
  count!: number
}

export class YearEnvelopesDto {
  @ApiProperty({
    type: 'integer',
    description: 'Active envelopes with a target that reached it.',
  })
  reachedCount!: number

  @ApiProperty({
    type: 'integer',
    description: 'Active envelopes with a target.',
  })
  withTargetCount!: number
}

export class YearReviewDto {
  @ApiProperty({ type: YearPeriodDto })
  period!: YearPeriodDto

  @ApiProperty({
    type: 'integer',
    isArray: true,
    description: 'Years with at least one transaction, oldest first.',
  })
  years!: number[]

  @ApiProperty({ type: YearFlowDto, description: 'The year up to `until`.' })
  totals!: YearFlowDto

  @ApiProperty({
    type: YearFlowDto,
    nullable: true,
    description:
      'The previous year up to `previousUntil` (like for like); null when the data does not start in its January (a year known in part is not compared) or it has no transaction in that range.',
  })
  previous!: YearFlowDto | null

  @ApiProperty({
    type: YearMonthDto,
    isArray: true,
    description: 'The 12 months, January first.',
  })
  months!: YearMonthDto[]

  @ApiProperty({
    type: YearCategoryDto,
    isArray: true,
    description: `The ${YEAR_TOP_CATEGORIES} expense categories that cost the most, one-offs included.`,
  })
  categories!: YearCategoryDto[]

  @ApiProperty({
    type: 'integer',
    description: 'Expenses outside `categories`, positive cents.',
  })
  otherCents!: number

  @ApiProperty({
    type: YearCategoryDto,
    nullable: true,
    description:
      'The category that grew the most against the previous year (like for like); null when `previous` is null or nothing grew.',
  })
  biggestIncrease!: YearCategoryDto | null

  @ApiProperty({ type: YearNetWorthDto })
  netWorth!: YearNetWorthDto

  @ApiProperty({
    type: YearRecurringDto,
    nullable: true,
    description: 'Today’s recurring debits; only for the current year.',
  })
  recurring!: YearRecurringDto | null

  @ApiProperty({
    type: YearEnvelopesDto,
    nullable: true,
    description: 'Today’s envelopes; only for the current year.',
  })
  envelopes!: YearEnvelopesDto | null
}
