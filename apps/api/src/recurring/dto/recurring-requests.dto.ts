import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator'
import {
  RECURRING_CADENCES,
  RECURRING_STATUSES,
  type RecurringCadence,
  type RecurringStatus,
} from '#/database/schema/domain-enums'
import { PREPAID_TERM_MAX_MONTHS, PREPAID_TERM_MIN_MONTHS } from '../prepaid'
import { DAY_PATTERN } from '#/common/calendar'
import { RECURRING_ICON_MAX } from '../item-icon'

import {
  RECURRING_NAME_MAX,
  RECURRING_NOTES_MAX,
  RECURRING_CONFIRM_MAX_IDS,
  CADENCE_DOC,
  STATUS_DOC,
  TERM_DOC,
  DATE_DOC,
  ICON_DOC,
  TrimToNull,
} from './recurring-docs'

// ---------------------------------------------------------------------------
// Queries and bodies
// ---------------------------------------------------------------------------

export class RecurringListQueryDto {
  @ApiPropertyOptional({
    ...STATUS_DOC,
    description: 'Only items with this status. Default: every item.',
  })
  @IsOptional()
  @IsIn(RECURRING_STATUSES)
  status?: RecurringStatus
}

export class UpdateRecurringItemDto {
  @ApiPropertyOptional({
    ...STATUS_DOC,
    description: 'Confirm, dismiss, or put back among the suggestions.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsIn(RECURRING_STATUSES)
  status?: RecurringStatus

  @ApiPropertyOptional({
    type: String,
    minLength: 1,
    maxLength: RECURRING_NAME_MAX,
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(RECURRING_NAME_MAX)
  name?: string

  @ApiPropertyOptional({ ...ICON_DOC, maxLength: RECURRING_ICON_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(RECURRING_ICON_MAX)
  @Matches(/^(?:brand:[a-z0-9]+|icon:[a-z0-9-]+|monogram)$/)
  icon?: string | null

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Null removes the category.',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null

  @ApiPropertyOptional({ type: Boolean })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsBoolean()
  isFixedCost?: boolean

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'Shown in « Abonnements » (#767). True also makes it a fixed cost; `isFixedCost: false` clears it.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsBoolean()
  isSubscription?: boolean

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    description:
      "The owner's amount per charge in positive cents (#767), used instead of the detected one; null follows the detection. 400 on a prepaid item.",
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000_000_00)
  amountCents?: number | null

  @ApiPropertyOptional({
    ...CADENCE_DOC,
    nullable: true,
    description: 'Cadence used instead of the detected one; null = detected.',
  })
  @IsOptional()
  @IsIn(RECURRING_CADENCES)
  cadence?: RecurringCadence | null

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: RECURRING_NOTES_MAX,
    description: 'Null or empty removes the notes.',
  })
  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(RECURRING_NOTES_MAX)
  notes?: string | null

  @ApiPropertyOptional({
    ...DATE_DOC,
    nullable: true,
    description:
      'Cancellation (« Résilier »), confirmed items only: the first day no charge is expected any more (past, today or future). Null reactivates the item. Refused to access tokens.',
  })
  @IsOptional()
  @Matches(DAY_PATTERN, {
    message: 'endedOn must be a YYYY-MM-DD date',
  })
  @IsISO8601({ strict: true })
  endedOn?: string | null

  @ApiPropertyOptional({
    ...TERM_DOC,
    nullable: true,
    description:
      'Prepaid term in months (#314): the subscription is paid upfront for the term. Set on an item without payments linked, its latest debit becomes the payment. Null makes it an ordinary item again (its payments are unlinked).',
  })
  @IsOptional()
  @IsInt()
  @Min(PREPAID_TERM_MIN_MONTHS)
  @Max(PREPAID_TERM_MAX_MONTHS)
  termMonths?: number | null

  @ApiPropertyOptional({
    type: Boolean,
    description:
      '« Garder » (true): the owner keeps the coming renewal of a prepaid item, whose reminder then goes away; false shows it again.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsBoolean()
  keepRenewal?: boolean

  @ApiPropertyOptional({
    type: Boolean,
    description:
      "« Créer l'opération à l'avance » (#661): Capi creates each charge of a confirmed monthly or weekly debit as a manual expense on its day, each income of a credit as a manual income (#967).",
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsBoolean()
  createsExpected?: boolean

  @ApiPropertyOptional({
    type: Boolean,
    description:
      '« Juste pour moi » (#1879): its charges to come are left out of the sharing of their category; true also stops its own share.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsBoolean()
  justForMe?: boolean

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 1,
    description:
      'Credit left with the provider (#914), used up by the next charges; null clears it. 400 on a credit or a prepaid item.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000_000_00)
  creditCents?: number | null
}

/** Cadences charged ahead (#661), the ones an item added by hand takes. */
const FOLLOW_CADENCES_DOC = ['monthly', 'weekly'] as const

const AMOUNT_DOC = {
  type: 'integer',
  minimum: 1,
  example: 10800,
} as const
const AMOUNT_MAX_CENTS = 100_000_000_00

export class CreateRecurringItemDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: RECURRING_NAME_MAX })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(RECURRING_NAME_MAX)
  name!: string

  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'The bank account it is charged to (checking or savings).',
  })
  @IsUUID()
  accountId!: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Default: none (the expected charges then need a review).',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null

  @ApiProperty({
    ...AMOUNT_DOC,
    description: 'The price of one charge, positive cents.',
  })
  @IsInt()
  @Min(1)
  @Max(AMOUNT_MAX_CENTS)
  amountCents!: number

  @ApiProperty({ enum: FOLLOW_CADENCES_DOC, enumName: 'FollowCadence' })
  @IsIn(FOLLOW_CADENCES_DOC)
  cadence!: 'monthly' | 'weekly'

  @ApiProperty({
    ...DATE_DOC,
    description:
      'Its first charge, within a year back or ahead: the next ones follow at the cadence. Charges more than 7 days back are on the statement already: the credit they used is taken off.',
  })
  @Matches(DAY_PATTERN, { message: 'startsOn must be a YYYY-MM-DD date' })
  @IsISO8601({ strict: true })
  startsOn!: string

  @ApiPropertyOptional({
    ...AMOUNT_DOC,
    nullable: true,
    description:
      'Credit left with the provider (« Crédit restant »), used up by the first charges.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(AMOUNT_MAX_CENTS)
  creditCents?: number | null

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'Shown in « Abonnements » (#767), default true; false files it under « Autres charges fixes ». A fixed cost either way.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsBoolean()
  isSubscription?: boolean
}

export class ChangePlanDto {
  @ApiProperty({
    ...AMOUNT_DOC,
    description: 'The new plan’s price per charge, positive cents.',
  })
  @IsInt()
  @Min(1)
  @Max(AMOUNT_MAX_CENTS)
  amountCents!: number

  @ApiProperty({ enum: FOLLOW_CADENCES_DOC, enumName: 'FollowCadence' })
  @IsIn(FOLLOW_CADENCES_DOC)
  cadence!: 'monthly' | 'weekly'

  @ApiProperty({
    ...DATE_DOC,
    description:
      'The new plan’s first charge, within a year back or ahead (a change dated back to its real day: the credit the charges more than 7 days back used is taken off).',
  })
  @Matches(DAY_PATTERN, { message: 'startsOn must be a YYYY-MM-DD date' })
  @IsISO8601({ strict: true })
  startsOn!: string

  @ApiPropertyOptional({
    ...AMOUNT_DOC,
    nullable: true,
    description:
      'Credit carried over from the old plan, used up by the new plan’s first charges. Null or omitted: none.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(AMOUNT_MAX_CENTS)
  creditCents?: number | null

  @ApiPropertyOptional({
    type: String,
    minLength: 1,
    maxLength: RECURRING_NAME_MAX,
    description: 'A new name (« Claude Max »); omitted keeps it.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(RECURRING_NAME_MAX)
  name?: string
}

export class DeclarePrepaidDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'The upfront payment: an expense (money out).',
  })
  @IsUUID()
  transactionId!: string

  @ApiProperty({ ...TERM_DOC, description: 'Months the payment covers.' })
  @IsInt()
  @Min(PREPAID_TERM_MIN_MONTHS)
  @Max(PREPAID_TERM_MAX_MONTHS)
  termMonths!: number

  @ApiPropertyOptional({
    type: String,
    minLength: 1,
    maxLength: RECURRING_NAME_MAX,
    description: 'Default: the merchant, or the existing item’s name.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(RECURRING_NAME_MAX)
  name?: string

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Default: true for a new item, kept for an existing one.',
  })
  @ValidateIf((_o: object, value: unknown) => value !== undefined)
  @IsBoolean()
  isFixedCost?: boolean
}

/** Cadences an expense can be followed at by hand (#784). */
export const FOLLOW_CADENCES = ['monthly', 'weekly'] as const
export type FollowCadence = (typeof FOLLOW_CADENCES)[number]

export class FollowTransactionDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'An expense (money out) of one of the owner’s accounts.',
  })
  @IsUUID()
  transactionId!: string

  @ApiProperty({
    enum: FOLLOW_CADENCES,
    enumName: 'FollowCadence',
    nullable: true,
    description:
      'How often it comes back: its series becomes, or is created as, a confirmed item of that cadence. `null`: not a recurring charge, its series is dismissed (never suggested again).',
  })
  @ValidateIf((_o: object, value: unknown) => value !== null)
  @IsIn(FOLLOW_CADENCES)
  cadence!: FollowCadence | null
}

export class ConfirmRecurringItemsDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    minItems: 1,
    maxItems: RECURRING_CONFIRM_MAX_IDS,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(RECURRING_CONFIRM_MAX_IDS)
  @IsUUID('all', { each: true })
  ids!: string[]
}

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------
