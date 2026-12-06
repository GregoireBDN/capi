import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator'
import {
  CATEGORY_ICONS,
  CATEGORY_ICON_DOC,
  type CategoryIcon,
} from '#/categories/category-icons'
import { PERIOD_STATUSES, type PeriodStatus } from '#/coverage/period'
import { SHARED_LINE_NAME_MAX } from './shared-budgets.schema'
import { MONTH_PATTERN } from '#/common/calendar'

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

export const SHARED_BUDGET_STATES = [
  'invited',
  'waiting',
  'joined',
  'alone',
] as const
export type SharedBudgetState = (typeof SHARED_BUDGET_STATES)[number]

export const SHARED_LINE_STATUSES = ['under', 'warning', 'over'] as const

const STATE_DOC =
  '`invited`: the other created it, the user has not joined yet; `waiting`: the user created it, the other has not joined yet; `joined`: both are in it; `alone`: the other left, the history stays.'

/** A shared budget as the signed-in user sees it in a list (#562). */
export class SharedBudgetSummaryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    type: String,
    description:
      'The other member, by the user’s own contact for them (their account name otherwise).',
  })
  partnerName!: string

  @ApiProperty({
    enum: SHARED_BUDGET_STATES,
    enumName: 'SharedBudgetState',
    description: STATE_DOC,
  })
  state!: SharedBudgetState
}

/** A linked contact a shared budget can be started with. */
export class SharedBudgetCandidateDto {
  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  name!: string
}

export class SharedBudgetsDto {
  @ApiProperty({ type: [SharedBudgetSummaryDto] })
  budgets!: SharedBudgetSummaryDto[]

  @ApiProperty({
    type: [SharedBudgetCandidateDto],
    description:
      'Linked contacts (#561) without a shared budget with the user yet.',
  })
  candidates!: SharedBudgetCandidateDto[]
}

export class CreateSharedBudgetDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'A contact linked to a Capi user (#561).',
  })
  @IsUUID()
  contactId!: string
}

export class SharedBudgetRefDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  budgetId!: string
}

/** One member's month in a shared budget. */
export class SharedMemberMonthDto {
  @ApiProperty({ enum: ['me', 'partner'], enumName: 'SharedBudgetMember' })
  member!: 'me' | 'partner'

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({
    enum: PERIOD_STATUSES,
    enumName: 'PeriodStatus',
    nullable: true,
    description:
      'Their month: `partial` up to `dataUntil`, `empty`, or null when they never opened it.',
  })
  status!: PeriodStatus | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  dataUntil!: string | null

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'When they last wrote their figures (their last visit).',
  })
  syncedAt!: Date | null

  @ApiProperty({ type: Number, description: 'Integer cents, every line.' })
  spentCents!: number
}

export class SharedLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty(CATEGORY_ICON_DOC)
  icon!: CategoryIcon | null

  @ApiProperty({ type: String, nullable: true })
  color!: string | null

  @ApiProperty({ type: Number, description: 'Monthly target, integer cents.' })
  targetCents!: number

  @ApiProperty({ type: String, description: 'Month the target applies from.' })
  effectiveFrom!: string

  @ApiProperty({ type: Number })
  meCents!: number

  @ApiProperty({ type: Number })
  partnerCents!: number

  @ApiProperty({ type: Number, description: 'Both members.' })
  spentCents!: number

  @ApiProperty({ type: Number })
  remainingCents!: number

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'Partial month: both members through `comparedThrough` (like for like).',
  })
  comparedCents!: number | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'Partial month: the target at an even pace through that day.',
  })
  paceCents!: number | null

  @ApiProperty({ enum: SHARED_LINE_STATUSES, enumName: 'SharedLineStatus' })
  status!: 'under' | 'warning' | 'over'

  @ApiProperty({
    type: [String],
    description: 'The user’s own categories that fill this line.',
  })
  categoryIds!: string[]

  @ApiProperty({
    type: Boolean,
    description: 'Whether the user shows the other the detail of this line.',
  })
  shareDetail!: boolean

  @ApiProperty({
    type: Boolean,
    description: 'Whether the other shows the user their detail.',
  })
  partnerShares!: boolean
}

export class SharedBudgetTotalsDto {
  @ApiProperty({ type: Number })
  targetCents!: number

  @ApiProperty({ type: Number })
  spentCents!: number

  @ApiProperty({ type: Number })
  remainingCents!: number

  @ApiProperty({ type: Number })
  overCount!: number

  @ApiProperty({ type: Number })
  warningCount!: number
}

/** A shared budget's month (#562). */
export class SharedBudgetMonthDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, example: '2026-11' })
  month!: string

  @ApiProperty({ type: String })
  partnerName!: string

  @ApiProperty({
    enum: SHARED_BUDGET_STATES,
    enumName: 'SharedBudgetState',
    description: STATE_DOC,
  })
  state!: SharedBudgetState

  @ApiProperty({ type: [SharedMemberMonthDto] })
  members!: SharedMemberMonthDto[]

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'A member’s month is partial: the day both are compared through.',
  })
  comparedThrough!: number | null

  @ApiProperty({ type: [SharedLineDto] })
  lines!: SharedLineDto[]

  @ApiProperty({ type: SharedBudgetTotalsDto })
  totals!: SharedBudgetTotalsDto
}

export class SharedOperationDto {
  @ApiProperty({ type: String, format: 'date' })
  bookedOn!: string

  @ApiProperty({ type: String })
  label!: string

  @ApiProperty({ type: Number, description: 'Positive when spent.' })
  amountCents!: number
}

/** A line's operations: the user's own, and the other's when they share. */
export class SharedLineDetailDto {
  @ApiProperty({ type: [SharedOperationDto] })
  mine!: SharedOperationDto[]

  @ApiProperty({
    type: [SharedOperationDto],
    nullable: true,
    description: 'Null when the other does not share their detail.',
  })
  partner!: SharedOperationDto[] | null
}

const MONTH_DOC = { type: String, example: '2026-11' } as const

export class CreateSharedLineDto extends SharedBudgetRefDto {
  @ApiProperty({ type: String, maxLength: SHARED_LINE_NAME_MAX })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SHARED_LINE_NAME_MAX)
  name!: string

  @ApiPropertyOptional({ ...CATEGORY_ICON_DOC, nullable: false })
  @IsOptional()
  @IsIn(CATEGORY_ICONS)
  icon?: CategoryIcon

  @ApiPropertyOptional({ type: String, example: '#1baf7a' })
  @IsOptional()
  @Matches(/^#[0-9a-f]{6}$/i)
  color?: string

  @ApiProperty({ type: Number, description: 'Monthly target, integer cents.' })
  @IsInt()
  @Min(1)
  targetCents!: number

  @ApiProperty({ ...MONTH_DOC, description: 'First month of the line.' })
  @Matches(MONTH_PATTERN)
  month!: string
}

export class UpdateSharedLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  lineId!: string

  @ApiPropertyOptional({ type: String, maxLength: SHARED_LINE_NAME_MAX })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(SHARED_LINE_NAME_MAX)
  name?: string

  @ApiPropertyOptional({ ...CATEGORY_ICON_DOC, nullable: false })
  @IsOptional()
  @IsIn(CATEGORY_ICONS)
  icon?: CategoryIcon

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @Matches(/^#[0-9a-f]{6}$/i)
  color?: string

  @ApiPropertyOptional({
    type: Number,
    description: 'New monthly target from `month` on, integer cents.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  targetCents?: number

  @ApiProperty({
    ...MONTH_DOC,
    description: 'Month a new target applies from.',
  })
  @Matches(MONTH_PATTERN)
  month!: string
}

export class EndSharedLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  lineId!: string

  @ApiProperty({ ...MONTH_DOC, description: 'First month without the line.' })
  @Matches(MONTH_PATTERN)
  month!: string
}

export class MapSharedLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  lineId!: string

  @ApiProperty({
    type: [String],
    description:
      'The user’s own expense categories that fill the line (any other mapping of them in this budget moves here).',
  })
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  categoryIds!: string[]

  @ApiProperty({
    type: Boolean,
    description:
      'Show the other the operations of these categories (off by default).',
  })
  @IsBoolean()
  shareDetail!: boolean
}

export class SharedMonthQueryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  budget!: string

  @ApiPropertyOptional({ ...MONTH_DOC })
  @IsOptional()
  @Matches(MONTH_PATTERN)
  month?: string
}

export class SharedLineQueryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  line!: string

  @ApiProperty({ ...MONTH_DOC })
  @Matches(MONTH_PATTERN)
  month!: string
}
