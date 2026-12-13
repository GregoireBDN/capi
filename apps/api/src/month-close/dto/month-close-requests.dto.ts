import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator'
import { MONTH_PATTERN } from '#/common/calendar'
import { IsOmittable } from '#/common/omittable'

/** The month review's steps and constants, and its request bodies. */

/** The steps of the review, in order. */
export const MONTH_CLOSE_STEPS = [
  'imports',
  'review_queue',
  'recurring',
  'budget',
  'savings',
  'investments',
  'close',
] as const
export type MonthCloseStep = (typeof MONTH_CLOSE_STEPS)[number]

/**
 * Steps the owner marks as seen by hand: only `recurring` counts since #541
 * (budget and savings are always done); the others are kept for stored rows.
 */
export const ACKNOWLEDGEABLE_STEPS = ['recurring', 'budget', 'savings'] as const
export type AcknowledgeableStep = (typeof ACKNOWLEDGEABLE_STEPS)[number]

export const MONTH_CLOSE_NOTES_MAX = 4000

/** One-off transactions listed in the report, largest first. */
export const REPORT_ONE_OFFS = 5

export const REPORT_CATEGORY_KINDS = ['income', 'expense'] as const
export type ReportCategoryKind = (typeof REPORT_CATEGORY_KINDS)[number]

export const REPORT_CHANGE_FIELDS = [
  'income',
  'expense',
  'net',
  'net_worth',
  'category',
] as const
export type ReportChangeField = (typeof REPORT_CHANGE_FIELDS)[number]

/* ==========================================================================
 * REQUESTS
 * ========================================================================= */

export class MonthParamDto {
  @ApiProperty({
    type: String,
    pattern: MONTH_PATTERN.source,
    example: '2026-10',
  })
  @Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' })
  month!: string
}

export class UpdateMonthCloseDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MONTH_CLOSE_NOTES_MAX,
    description: 'Notes of the month; empty or null clears them.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MONTH_CLOSE_NOTES_MAX)
  notes?: string | null

  @ApiPropertyOptional({
    enum: ACKNOWLEDGEABLE_STEPS,
    enumName: 'AcknowledgeableStep',
    isArray: true,
    description: 'Steps marked as seen; replaces the current list.',
  })
  @IsOmittable()
  @IsArray()
  @ArrayUnique()
  @IsIn(ACKNOWLEDGEABLE_STEPS, { each: true })
  acknowledged?: AcknowledgeableStep[]
}

export class CloseMonthDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MONTH_CLOSE_NOTES_MAX,
    description: 'Notes saved with the close (kept as they are when absent).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MONTH_CLOSE_NOTES_MAX)
  notes?: string | null
}
