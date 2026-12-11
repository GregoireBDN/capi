import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, Matches } from 'class-validator'
import { CATEGORY_ICON_DOC } from '#/categories/category-icons'
import type { CategoryIcon } from '#/categories/category-icons'
import { MONTH_PATTERN } from '#/common/calendar'
import { MonthPeriodDto } from '#/coverage/dto/period.dto'
import {
  FLOW_BLOCKS,
  FLOW_SOURCES,
  type FlowBlockKey,
  type FlowSourceKey,
} from '../flow'

export class MoneyFlowQueryDto {
  @ApiPropertyOptional({
    type: String,
    pattern: MONTH_PATTERN.source,
    example: '2026-11',
    description:
      'Calendar month (YYYY-MM). Default: the current month in Europe/Paris when it has data, else the month the data stops in.',
  })
  @IsOptional()
  @Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' })
  month?: string
}

export class MoneyFlowSourceDto {
  @ApiProperty({
    enum: FLOW_SOURCES,
    enumName: 'MoneyFlowSourceKey',
    description:
      '`income`: every income line of the month, merged. `reserves`: money taken back from savings or investments (net of the month). `balance`: what went out beyond income and reserves, taken from the accounts themselves.',
  })
  key!: FlowSourceKey

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number
}

export class MoneyFlowPartDto {
  @ApiProperty({
    type: String,
    description:
      'A category id, `uncategorized`, `savings` / `investments` (block `saved`) or `left` (block `left`).',
  })
  key!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({ type: String, nullable: true })
  name!: string | null

  @ApiProperty({ type: String, nullable: true, example: '#d97706' })
  color!: string | null

  @ApiProperty(CATEGORY_ICON_DOC)
  icon!: CategoryIcon | null

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number
}

export class MoneyFlowBlockDto {
  @ApiProperty({
    enum: FLOW_BLOCKS,
    enumName: 'MoneyFlowBlockKey',
    description:
      'Where money went. `fixed`, `subscriptions`, `everyday`: expenses, by the section of their confirmed recurring debit (Abonnements), else by category. `saved`: net set aside (« Mis de côté »). `left`: what is left of income and reserves.',
  })
  key!: FlowBlockKey

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number

  @ApiProperty({
    type: [MoneyFlowPartDto],
    description: 'Biggest first; they add up to `amountCents`.',
  })
  parts!: MoneyFlowPartDto[]
}

export class MoneyFlowDto {
  @ApiProperty({ type: String, example: '2026-11' })
  month!: string

  @ApiProperty({ type: MonthPeriodDto })
  period!: MonthPeriodDto

  @ApiProperty({
    type: [MoneyFlowSourceDto],
    description:
      'In order; empty when nothing moved. Sources and blocks add up to the same total.',
  })
  sources!: MoneyFlowSourceDto[]

  @ApiProperty({
    type: [MoneyFlowBlockDto],
    description: 'In order, only those with money.',
  })
  blocks!: MoneyFlowBlockDto[]
}
