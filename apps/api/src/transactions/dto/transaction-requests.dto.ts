import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  NotEquals,
  ValidateNested,
} from 'class-validator'
import {
  TRANSACTION_KINDS,
  type TransactionKind,
} from '#/database/schema/domain-enums'
import { MONTH_PATTERN } from '#/common/calendar'

import {
  TRANSACTIONS_PAGE_LIMIT_DEFAULT,
  TRANSACTIONS_PAGE_LIMIT_MAX,
  BULK_UPDATE_MAX_IDS,
  NOTE_MAX,
  SEARCH_MAX,
  NotNullIfPresent,
  QueryBoolean,
  CalendarDate,
  AmountBound,
  KIND_DOC,
} from './transaction-docs'

/** Orders of `GET /transactions`; ties are always broken by id. */
const TRANSACTION_SORTS = [
  'date_desc',
  'date_asc',
  'amount_asc',
  'amount_desc',
] as const
export type TransactionSort = (typeof TRANSACTION_SORTS)[number]

/** Most ids one `ids` filter may list (one page of the list). */
const TRANSACTION_IDS_FILTER_MAX = TRANSACTIONS_PAGE_LIMIT_MAX

/** Filters shared by the list and the summary. */
export class TransactionFiltersQueryDto {
  @ApiPropertyOptional({
    type: String,
    example:
      '7f0c5a7e-2d1b-4c3a-9e8f-123456789abc,3b9d2f1e-8c7a-4b6d-9e0f-abcdef012345',
    description: `Only these transactions: comma-separated ids, at most ${TRANSACTION_IDS_FILTER_MAX} (unknown ids are ignored). Used to show the current state of a selection before changing it.`,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(TRANSACTION_IDS_FILTER_MAX)
  @IsUUID('all', { each: true })
  ids?: string[]

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Only transactions in (true) or out of (false) review.',
  })
  @QueryBoolean()
  needsReview?: boolean

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Only one-off (true) or recurring (false) transactions.',
  })
  @QueryBoolean()
  isOneOff?: boolean

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  accountId?: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description: 'Cannot be combined with `uncategorized`.',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'Only the transfers linked to this account (#296): money sent to it or received from it.',
  })
  @IsOptional()
  @IsUUID()
  counterpartAccountId?: string

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'true: only transactions without a category; false: only categorized ones.',
  })
  @QueryBoolean()
  uncategorized?: boolean

  @ApiPropertyOptional(KIND_DOC)
  @IsOptional()
  @IsIn(TRANSACTION_KINDS)
  kind?: TransactionKind

  @ApiPropertyOptional({
    type: Boolean,
    description:
      'Only refunds (true), or everything else (false): money in filed in an expense category, whole or a split part of it, or paid back by a contact.',
  })
  @QueryBoolean()
  refund?: boolean

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description: 'Inclusive lower bound on the booking date (YYYY-MM-DD).',
  })
  @CalendarDate()
  from?: string

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    description: 'Inclusive upper bound on the booking date (YYYY-MM-DD).',
  })
  @CalendarDate()
  to?: string

  @ApiPropertyOptional({
    type: String,
    pattern: MONTH_PATTERN.source,
    example: '2026-10',
    description:
      'Calendar month (YYYY-MM): shortcut for `from` = its first day and `to` = its last day. Cannot be combined with `from` or `to`.',
  })
  @IsOptional()
  @Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' })
  month?: string

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 0,
    description:
      'Inclusive lower bound on the amount in cents, its sign ignored: 1250 finds −12,50 € and +12,50 €.',
  })
  @AmountBound()
  minAmountCents?: number

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 0,
    description:
      'Inclusive upper bound on the amount in cents, its sign ignored.',
  })
  @AmountBound()
  maxAmountCents?: number

  @ApiPropertyOptional({
    type: String,
    maxLength: SEARCH_MAX,
    description: 'Case-insensitive search in the raw label and merchant.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(SEARCH_MAX)
  q?: string
}

export class ListTransactionsQueryDto extends TransactionFiltersQueryDto {
  @ApiPropertyOptional({
    enum: TRANSACTION_SORTS,
    enumName: 'TransactionSort',
    default: 'date_desc',
    description:
      'By booking date or by signed amount (`amount_asc` = biggest expenses first). Ties: booking date, newest first, then id.',
  })
  @IsOptional()
  @IsIn(TRANSACTION_SORTS)
  sort?: TransactionSort

  @ApiPropertyOptional({ type: 'integer', minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page?: number

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: TRANSACTIONS_PAGE_LIMIT_MAX,
    default: TRANSACTIONS_PAGE_LIMIT_DEFAULT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(TRANSACTIONS_PAGE_LIMIT_MAX)
  limit?: number
}

export class TransactionSummaryDto {
  @ApiProperty({
    type: 'integer',
    description: 'Transactions matching the filters, transfers included.',
  })
  count!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Signed sum of `income` transactions, in cents. Transfers are never counted.',
  })
  incomeCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Signed sum of `expense` transactions, in cents (negative when money went out; refunds filed as expenses reduce it). Transfers are never counted.',
  })
  expenseCents!: number

  @ApiProperty({
    type: 'integer',
    description: '`incomeCents` + `expenseCents`: transfers excluded.',
  })
  netCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Part of `incomeCents` from one-off transactions.',
  })
  oneOffIncomeCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Part of `expenseCents` from one-off transactions.',
  })
  oneOffExpenseCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Transfers between own accounts among the matches, left out of the sums.',
  })
  transferCount!: number
}

export class ReviewCountDto {
  @ApiProperty({
    type: 'integer',
    description: 'Transactions waiting in the review queue.',
  })
  count!: number
}

const CATEGORY_CHANGE_DOC =
  'Setting a category files the transaction by hand (`ruleId` = null, so rules never overwrite it), gives it the category’s kind (#368: a `kind` sent with it must be that kind, else 400), and takes it out of review unless `needsReview` is sent. `null` removes the category (the kind is kept unless sent).'

const RULE_ID_DOC =
  'Restores a categorization made by a rule (e.g. to undo a correction). Requires `categoryId`, equal to the rule’s category.'

/** Fields shared by the single and the bulk update. */
class TransactionChangesDto {
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: CATEGORY_CHANGE_DOC,
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: RULE_ID_DOC,
  })
  @IsOptional()
  @IsUUID()
  ruleId?: string | null

  @ApiPropertyOptional({
    ...KIND_DOC,
    description:
      'Kind of an uncategorized transaction (e.g. `transfer` for a move between own accounts). A categorized transaction has its category’s kind (#368): a different kind is refused (400), choose a category of that kind instead.',
  })
  @NotNullIfPresent()
  @IsIn(TRANSACTION_KINDS)
  kind?: TransactionKind

  @ApiPropertyOptional({ type: Boolean })
  @NotNullIfPresent()
  @IsBoolean()
  needsReview?: boolean

  @ApiPropertyOptional({ type: Boolean })
  @NotNullIfPresent()
  @IsBoolean()
  isOneOff?: boolean

  @ApiPropertyOptional({
    type: Boolean,
    description:
      '« Juste pour moi » (#1879): the shares its category made go and it makes no other; `false` lets the category share it again. Refused (400) on an expense shared otherwise: remove those shares first (removing them all sets it).',
  })
  @NotNullIfPresent()
  @IsBoolean()
  justForMe?: boolean
}

/** Partial update: omitted fields are left unchanged. */
export class UpdateTransactionDto extends TransactionChangesDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: NOTE_MAX,
    description: 'Free text; an empty string clears it.',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
  })
  @IsString()
  @MaxLength(NOTE_MAX)
  note?: string | null

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Links a transfer to the owner’s other account it goes to or comes from (#296); `null` unlinks it. Only on a transfer (or with `kind: transfer`), never the transaction’s own account. A kind other than `transfer` unlinks it.',
  })
  @IsOptional()
  @IsUUID()
  counterpartAccountId?: string | null
}

export class BulkUpdateTransactionsDto extends TransactionChangesDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    minItems: 1,
    maxItems: BULK_UPDATE_MAX_IDS,
    description: 'Unknown ids are ignored (see `updated`).',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BULK_UPDATE_MAX_IDS)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ids!: string[]
}

/** Most parts of one split. */
const SPLIT_MAX_PARTS = 20

export class SplitPartDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  categoryId!: string

  @ApiProperty({
    type: 'integer',
    description: 'Signed integer cents, same sign as the transaction, never 0.',
  })
  @IsInt()
  @NotEquals(0)
  amountCents!: number
}

export class SplitTransactionDto {
  @ApiProperty({
    type: [SplitPartDto],
    minItems: 2,
    maxItems: SPLIT_MAX_PARTS,
    description:
      'Replaces the parts. They must sum exactly to the transaction amount. Each counts with its category’s kind (an incoming part in an expense category is a refund of it); a transfer category cannot be mixed with income or expense categories.',
  })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(SPLIT_MAX_PARTS)
  @ValidateNested({ each: true })
  @Type(() => SplitPartDto)
  parts!: SplitPartDto[]
}

export class BulkUpdateResultDto {
  @ApiProperty({ type: 'integer', description: 'Transactions updated.' })
  updated!: number
}
