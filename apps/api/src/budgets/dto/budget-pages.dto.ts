import { ApiProperty } from '@nestjs/swagger'
import {
  BudgetCategoryFields,
  type BudgetStatus,
  MONTH_DOC,
  STATUS_DOC,
} from './budget.dto'

/**
 * The history, suggestions and envelopes responses (#973: split out of
 * `budget.dto.ts`).
 */

export class BudgetHistoryCellDto {
  @ApiProperty(MONTH_DOC)
  month!: string

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Target in effect, null when not budgeted that month.',
  })
  targetCents!: number | null

  @ApiProperty({ type: 'integer' })
  spentCents!: number

  @ApiProperty({ ...STATUS_DOC, nullable: true })
  status!: BudgetStatus | null
}

export class BudgetHistoryCategoryDto extends BudgetCategoryFields {
  @ApiProperty({ type: [BudgetHistoryCellDto], description: 'Oldest first.' })
  months!: BudgetHistoryCellDto[]
}

export class BudgetHistoryTotalDto {
  @ApiProperty(MONTH_DOC)
  month!: string

  @ApiProperty({ type: 'integer', description: 'Sum of the targets.' })
  targetCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Spent in the categories budgeted that month.',
  })
  spentCents!: number

  @ApiProperty({ ...STATUS_DOC, nullable: true })
  status!: BudgetStatus | null

  @ApiProperty({
    type: 'integer',
    description: 'Sum of the planned income.',
  })
  plannedIncomeCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Income received in the planned categories.',
  })
  receivedIncomeCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Planned income − expense targets; null without planned income.',
  })
  plannedSavingsCents!: number | null
}

export class BudgetHistoryIncomeCellDto {
  @ApiProperty(MONTH_DOC)
  month!: string

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Planned income in effect, null when none that month.',
  })
  plannedCents!: number | null

  @ApiProperty({ type: 'integer' })
  receivedCents!: number
}

export class BudgetHistoryIncomeCategoryDto extends BudgetCategoryFields {
  @ApiProperty({
    type: [BudgetHistoryIncomeCellDto],
    description: 'Oldest first.',
  })
  months!: BudgetHistoryIncomeCellDto[]
}

export class BudgetHistoryDto {
  @ApiProperty({ type: [String], description: 'Oldest first.' })
  months!: string[]

  @ApiProperty({
    type: [BudgetHistoryCategoryDto],
    description:
      'Categories budgeted in at least one month of the window, by name.',
  })
  categories!: BudgetHistoryCategoryDto[]

  @ApiProperty({
    type: [BudgetHistoryIncomeCategoryDto],
    description:
      'Income categories planned in at least one month of the window, by name.',
  })
  income!: BudgetHistoryIncomeCategoryDto[]

  @ApiProperty({ type: [BudgetHistoryTotalDto], description: 'Oldest first.' })
  totals!: BudgetHistoryTotalDto[]
}

export class BudgetSuggestionDto extends BudgetCategoryFields {
  @ApiProperty({
    type: 'integer',
    description: 'Average rounded to the euro, in cents.',
  })
  suggestedCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Exact monthly average, in cents.',
  })
  averageCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Target in effect for `month`, if any.',
  })
  currentTargetCents!: number | null
}

export class BudgetSuggestionsDto {
  @ApiProperty({
    ...MONTH_DOC,
    description: 'Month the targets are for.',
  })
  month!: string

  @ApiProperty({
    type: [String],
    description: 'Averaged months, oldest first.',
  })
  months!: string[]

  @ApiProperty({
    type: 'integer',
    description:
      'Averaged months that have transactions: the divisor of the average, so a short history is not diluted.',
  })
  monthsWithData!: number

  @ApiProperty({
    type: [BudgetSuggestionDto],
    description: 'Expense categories with spending, biggest first.',
  })
  items!: BudgetSuggestionDto[]
}

export class IncomeSuggestionDto extends BudgetCategoryFields {
  @ApiProperty({
    type: 'integer',
    description:
      'Planned income suggested for the month, in cents rounded to the euro.',
  })
  suggestedCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Planned income in effect for `month`, if any.',
  })
  currentPlannedCents!: number | null

  @ApiProperty({
    type: [String],
    description:
      'Where the amount comes from: the recurring credits’ names, or empty when it is the plan of the month before.',
  })
  sources!: string[]
}

export class IncomeSuggestionsDto {
  @ApiProperty({ ...MONTH_DOC, description: 'Month the plan is for.' })
  month!: string

  @ApiProperty({
    type: [IncomeSuggestionDto],
    description:
      'The plan in effect (carried over from the month before) for the income categories that have one, else the confirmed recurring credits of the category at their typical amount (monthly equivalent); largest first.',
  })
  items!: IncomeSuggestionDto[]
}

export class EnvelopeDto extends BudgetCategoryFields {
  @ApiProperty({ type: 'integer', description: 'Monthly target in cents.' })
  targetCents!: number

  @ApiProperty({
    type: Boolean,
    description:
      'Flagged « suivre pendant le mois »; always true unless `all` was asked.',
  })
  tracked!: boolean

  @ApiProperty({
    type: 'integer',
    description:
      'Spent during the month (so far for the current one), in positive cents: imported and manual `expense` transactions of the category (refunds reduce it).',
  })
  spentCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Part of `spentCents` noted by hand, not imported yet.',
  })
  manualCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Part of `spentCents` paid by envelopes (#429): it adds to the target, so remaining, pace and status read `spentCents` − this.',
  })
  envelopePaidCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      '`targetCents` + `envelopePaidCents` − `spentCents` (negative when over).',
  })
  remainingCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Share of the target matching the days elapsed: target × day / days in the month, rounded. The whole target for a past month, 0 for a future one.',
  })
  paceCents!: number

  @ApiProperty({
    type: Boolean,
    description:
      'Spent more than `paceCents` during the current month: ahead of its pace. Always false for another month.',
  })
  aheadOfPace!: boolean

  @ApiProperty(STATUS_DOC)
  status!: BudgetStatus
}

export class EnvelopesDto {
  @ApiProperty({
    ...MONTH_DOC,
    description:
      'The month asked for, by default the current month in Europe/Paris.',
  })
  month!: string

  @ApiProperty({
    type: Boolean,
    description:
      'Whether `month` is the current month in Europe/Paris: only then is the pace a day of the month and expenses noted from the envelopes.',
  })
  current!: boolean

  @ApiProperty({
    type: String,
    format: 'date',
    description: 'Today in Europe/Paris.',
  })
  today!: string

  @ApiProperty({ type: 'integer', example: 13 })
  dayOfMonth!: number

  @ApiProperty({ type: 'integer', example: 30 })
  daysInMonth!: number

  @ApiProperty({
    type: [EnvelopeDto],
    description:
      'Budget lines followed during the month, in name order. Empty when none is.',
  })
  items!: EnvelopeDto[]
}
