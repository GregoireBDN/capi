import { applyDecorators } from '@nestjs/common'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator'
import { MONTH_PATTERN } from '#/common/calendar'
import {
  BUDGET_HISTORY_MONTHS_DEFAULT,
  BUDGET_HISTORY_MONTHS_MAX,
  BUDGET_NOTE_MAX,
  BUDGET_SUGGEST_MONTHS_DEFAULT,
  BUDGET_SUGGEST_MONTHS_MAX,
  BUDGET_TARGET_MAX_CENTS,
  MONTH_DOC,
} from './budget.dto'

/** The budget endpoints' queries and bodies (#973: split out of `budget.dto.ts`). */

/** Optional `YYYY-MM` query or body field. */
const OptionalMonth = () =>
  applyDecorators(
    IsOptional(),
    Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' }),
  )

/** Optional integer query field within bounds. */
const OptionalCount = (max: number) =>
  applyDecorators(
    IsOptional(),
    Type(() => Number),
    IsInt(),
    Min(1),
    Max(max),
  )

// ---------------------------------------------------------------------------
// Queries and bodies
// ---------------------------------------------------------------------------

export class BudgetMonthQueryDto {
  @ApiPropertyOptional({
    ...MONTH_DOC,
    description:
      'Calendar month (YYYY-MM). Default: the current month in Europe/Paris when it has data, else the month the data stops in.',
  })
  @OptionalMonth()
  month?: string
}

export class EnvelopesQueryDto {
  @ApiPropertyOptional({
    ...MONTH_DOC,
    description:
      'Calendar month (YYYY-MM). Default: the current month in Europe/Paris.',
  })
  @OptionalMonth()
  month?: string

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'Every expense budget line of the month, tracked or not (`tracked` says which), for the dashboard’s « Budgets suivis » on chosen categories (#495). Default: the tracked lines only.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  all?: boolean
}

export class BudgetHistoryQueryDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: BUDGET_HISTORY_MONTHS_MAX,
    default: BUDGET_HISTORY_MONTHS_DEFAULT,
    description: 'Number of months, ending with `month`.',
  })
  @OptionalCount(BUDGET_HISTORY_MONTHS_MAX)
  months?: number

  @ApiPropertyOptional({
    ...MONTH_DOC,
    description:
      'Last month of the window (YYYY-MM). Default: the current month in Europe/Paris.',
  })
  @OptionalMonth()
  month?: string
}

export class BudgetSuggestQueryDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: BUDGET_SUGGEST_MONTHS_MAX,
    default: BUDGET_SUGGEST_MONTHS_DEFAULT,
    description: 'Number of full months averaged, before `month`.',
  })
  @OptionalCount(BUDGET_SUGGEST_MONTHS_MAX)
  months?: number

  @ApiPropertyOptional({
    ...MONTH_DOC,
    description:
      'Month the targets are for (YYYY-MM); the averaged months are the ones before it. Default: the current month in Europe/Paris.',
  })
  @OptionalMonth()
  month?: string
}

export class IncomeSuggestQueryDto {
  @ApiPropertyOptional({
    ...MONTH_DOC,
    description:
      'Month the plan is for (YYYY-MM). Default: the current month in Europe/Paris.',
  })
  @OptionalMonth()
  month?: string
}

export class BudgetRemoveQueryDto {
  @ApiPropertyOptional({
    ...MONTH_DOC,
    description:
      'First month without a budget (YYYY-MM). Default: the current month in Europe/Paris. Earlier months keep their target.',
  })
  @OptionalMonth()
  from?: string
}

export class UpsertBudgetDto {
  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: BUDGET_TARGET_MAX_CENTS,
    example: 40_000,
    description:
      'Monthly target in integer cents: a spending target for an expense category, the planned income for an income category.',
  })
  @IsInt()
  @Min(1)
  @Max(BUDGET_TARGET_MAX_CENTS)
  monthlyTargetCents!: number

  @ApiPropertyOptional({
    ...MONTH_DOC,
    description:
      'First month the target applies to (YYYY-MM). Default: the current month in Europe/Paris. Earlier months keep their target; a target already set for a later month still takes over from that month.',
  })
  @OptionalMonth()
  effectiveFrom?: string

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: BUDGET_NOTE_MAX,
    description:
      'Free note. Omitted: kept from the target in effect; null or empty: removed.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @IsString()
  @MaxLength(BUDGET_NOTE_MAX)
  note?: string | null

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'Envelope: follow the category during the month on the dashboard (« Budget »). Omitted: kept from the target in effect. Expense categories only: true is refused for an income category.',
  })
  // Optional but never null: null used to reach the NOT NULL column (#861).
  @ValidateIf((_object: object, value: unknown) => value !== undefined)
  @IsBoolean()
  tracked?: boolean
}
