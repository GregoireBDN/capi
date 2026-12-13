import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator'
import { DAY_PATTERN, MONTH_PATTERN } from '#/common/calendar'
import {
  BUDGET_SUGGEST_MONTHS_DEFAULT,
  BUDGET_SUGGEST_MONTHS_MAX,
} from './budget.dto'
import { BudgetSuggestionDto, BudgetSuggestionsDto } from './budget-pages.dto'

/**
 * The subscriptions and fixed charges inside each budget line (#999): the
 * month's charges per category, and « Préparer le budget ».
 */

const MONTH_QUERY = {
  type: String,
  pattern: MONTH_PATTERN.source,
  example: '2026-12',
} as const

export class BudgetFixedChargesQueryDto {
  @ApiPropertyOptional({
    ...MONTH_QUERY,
    description: 'Month (YYYY-MM). Default: the current month in Europe/Paris.',
  })
  @IsOptional()
  @Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' })
  month?: string
}

export class BudgetPrepareQueryDto extends BudgetFixedChargesQueryDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: BUDGET_SUGGEST_MONTHS_MAX,
    default: BUDGET_SUGGEST_MONTHS_DEFAULT,
    description: 'Number of full months averaged, before `month`.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(BUDGET_SUGGEST_MONTHS_MAX)
  months?: number
}

export class BudgetFixedChargeDto {
  @ApiProperty({ type: String, format: 'uuid' })
  recurringItemId!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({
    type: 'integer',
    description:
      'The owner’s part, in positive cents (a contact’s share of a shared subscription left out, like `transaction_lines`).',
  })
  amountCents!: number

  @ApiProperty({
    type: Boolean,
    description:
      'Booked in the month (bank row or expected charge « Prévu »); false = still to come.',
  })
  charged!: boolean

  @ApiProperty({
    type: String,
    pattern: DAY_PATTERN.source,
    description: 'Day it was booked, or the day it is expected.',
  })
  on!: string
}

export class BudgetCategoryFixedChargesDto {
  @ApiProperty({ type: String, format: 'uuid' })
  categoryId!: string

  @ApiProperty({ type: [BudgetFixedChargeDto], description: 'By day.' })
  charges!: BudgetFixedChargeDto[]

  @ApiProperty({
    type: 'integer',
    description: 'Every charge of the month, booked or to come, in cents.',
  })
  fixedCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'The charges still to come, in cents.',
  })
  toComeCents!: number
}

export class BudgetFixedChargesDto {
  @ApiProperty({ ...MONTH_QUERY })
  month!: string

  @ApiProperty({
    type: [BudgetCategoryFixedChargesDto],
    description:
      'Expense categories with a confirmed recurring debit charged or expected in the month, biggest first.',
  })
  items!: BudgetCategoryFixedChargesDto[]
}

export class BudgetPreparedDto extends BudgetSuggestionDto {
  @ApiProperty({
    type: 'integer',
    description: 'The month’s fixed charges of the category, in cents.',
  })
  fixedCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Average of the rest: the past average less the monthly part of the recurring items it counts, never below zero, in cents.',
  })
  restCents!: number

  @ApiProperty({ type: [BudgetFixedChargeDto], description: 'By day.' })
  charges!: BudgetFixedChargeDto[]
}

export class BudgetPrepareDto extends OmitType(BudgetSuggestionsDto, [
  'items',
] as const) {
  @ApiProperty({
    type: [BudgetPreparedDto],
    description:
      'Expense categories with spending or fixed charges; `suggestedCents` = fixed charges + average of the rest, rounded to the euro. Biggest first.',
  })
  items!: BudgetPreparedDto[]
}
