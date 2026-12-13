import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator'
import {
  RULE_MATCH_TYPES,
  type RuleMatchType,
  TRANSACTION_KINDS,
  type TransactionKind,
} from '#/database/schema/domain-enums'
import {
  LABEL_PATTERN_MAX,
  PREVIEW_SAMPLE_SIZE,
  MATCH_WINDOW_MONTHS,
  CentsValidators,
  MATCH_TYPE_DOC,
} from './categorization-rule-docs'

/** A transaction whose category or kind the previewed rule would change. */
export class CategorizationRulePreviewTransactionDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty({ type: String })
  rawLabel!: string

  @ApiProperty({ type: String, nullable: true })
  merchant!: string | null

  @ApiProperty({ type: 'integer', description: 'Signed integer cents.' })
  amountCents!: number

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Current category (null: uncategorized).',
  })
  categoryId!: string | null

  @ApiProperty({ enum: TRANSACTION_KINDS, enumName: 'TransactionKind' })
  kind!: TransactionKind

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Category once the rules are re-applied (null: no rule matches, back to review).',
  })
  nextCategoryId!: string | null

  @ApiProperty({ enum: TRANSACTION_KINDS, enumName: 'TransactionKind' })
  nextKind!: TransactionKind
}

export class CategorizationRulePreviewDto {
  @ApiProperty({
    type: 'integer',
    description:
      'Transactions the rule would categorize once saved and the rules re-applied (first match wins). Manual categorizations are never counted.',
  })
  matched!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Of those, transactions that would leave the review queue (uncategorized ones waiting for review).',
  })
  leavingReview!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Transactions the rule categorizes today that it would no longer win (they go to the next matching rule, or back to review). Always 0 for a new rule.',
  })
  released!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Transactions whose category or kind would change because of this rule (matched or released).',
  })
  changed!: number

  @ApiProperty({
    type: [CategorizationRulePreviewTransactionDto],
    description: `The changed transactions, most recent first, at most ${PREVIEW_SAMPLE_SIZE}.`,
  })
  transactions!: CategorizationRulePreviewTransactionDto[]

  @ApiProperty({
    type: () => [CategorizationRuleConflictDto],
    description:
      'Other rules that also match transactions this rule matches but file them in another category, with who wins. Transactions filed by hand are never counted.',
  })
  conflicts!: CategorizationRuleConflictDto[]
}

/**
 * Two enabled rules matching the same transactions with different outcomes
 * (another category): the first in the evaluation order wins them.
 */
export class CategorizationRuleConflictDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description:
      'The rule that wins these transactions. In a preview, the id of a new rule is the nil UUID.',
  })
  winnerRuleId!: string

  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'The rule that matches them too but loses.',
  })
  loserRuleId!: string

  @ApiProperty({
    type: 'integer',
    description:
      'Transactions both rules match (not filed by hand), all dates.',
  })
  count!: number
}

/** The conditions of a rule, to list what it would catch. */
export class CategorizationRuleMatchesQueryDto {
  @ApiPropertyOptional({ ...MATCH_TYPE_DOC, default: 'contains' })
  @IsOptional()
  @IsIn(RULE_MATCH_TYPES)
  matchType?: RuleMatchType

  @ApiProperty({ type: String, minLength: 1, maxLength: LABEL_PATTERN_MAX })
  @IsString()
  @MinLength(1)
  @MaxLength(LABEL_PATTERN_MAX)
  labelPattern!: string

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  accountId?: string | null

  @ApiPropertyOptional({ type: 'integer', nullable: true })
  @IsOptional()
  @CentsValidators()
  minAmountCents?: number | null

  @ApiPropertyOptional({ type: 'integer', nullable: true })
  @IsOptional()
  @CentsValidators()
  maxAmountCents?: number | null
}

/** A transaction a rule's conditions match. */
export class CategorizationRuleMatchDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty({ type: String })
  rawLabel!: string

  @ApiProperty({ type: String, nullable: true })
  merchant!: string | null

  @ApiProperty({ type: 'integer', description: 'Signed integer cents.' })
  amountCents!: number

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'Filed by hand (a category, no rule): rules never change it.',
  })
  manual!: boolean
}

export class CategorizationRuleMatchesDto {
  @ApiProperty({
    type: String,
    format: 'date',
    description: `First day counted: ${MATCH_WINDOW_MONTHS} months before today (Europe/Paris).`,
  })
  since!: string

  @ApiProperty({
    type: 'integer',
    description: 'Transactions booked since `since` the conditions match.',
  })
  total!: number

  @ApiProperty({
    type: [CategorizationRuleMatchDto],
    description: `The most recent of them, at most ${PREVIEW_SAMPLE_SIZE}.`,
  })
  transactions!: CategorizationRuleMatchDto[]
}

/** How much a rule is used. */
export class CategorizationRuleUsageDto {
  @ApiProperty({ type: String, format: 'uuid' })
  ruleId!: string

  @ApiProperty({
    type: 'integer',
    description: `Transactions booked over the last ${MATCH_WINDOW_MONTHS} months its conditions match (any categorization, enabled or not).`,
  })
  matchCount!: number
}

export class CategorizationRulesInsightsDto {
  @ApiProperty({
    type: String,
    format: 'date',
    description: `First day of the match counts: ${MATCH_WINDOW_MONTHS} months before today (Europe/Paris).`,
  })
  since!: string

  @ApiProperty({ type: [CategorizationRuleUsageDto] })
  rules!: CategorizationRuleUsageDto[]

  @ApiProperty({
    type: [CategorizationRuleConflictDto],
    description:
      'Pairs of enabled rules matching the same transactions (not filed by hand) with different outcomes, most transactions first.',
  })
  conflicts!: CategorizationRuleConflictDto[]
}

export class ReorderCategorizationRulesDto {
  @ApiProperty({
    type: [String],
    format: 'uuid',
    description:
      'Every rule id, in the wanted evaluation order (first = evaluated first).',
  })
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(10_000)
  @IsUUID('all', { each: true })
  ids!: string[]
}

export class PreferCategorizationRuleDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'The rule this one must now be evaluated before.',
  })
  @IsUUID()
  overRuleId!: string
}
