import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator'
import {
  RULE_MATCH_TYPES,
  type RuleMatchType,
} from '#/database/schema/domain-enums'
import {
  LABEL_PATTERN_MAX,
  MERCHANT_MAX,
  RAW_LABEL_MAX,
  trim,
  NotNullIfPresent,
  CentsValidators,
  MATCH_TYPE_DOC,
  PRIORITY_DOC,
  PRIORITY_MIN,
  PRIORITY_MAX,
  COUNTERPART_DOC,
} from './categorization-rule-docs'

export {
  LABEL_PATTERN_MAX,
  PREVIEW_SAMPLE_SIZE,
  MATCH_WINDOW_MONTHS,
  CentsValidators,
  MATCH_TYPE_DOC,
} from './categorization-rule-docs'
export * from './categorization-rule-preview.dto'

export class CategorizationRuleDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    type: 'integer',
    description:
      'Creation order. Only breaks ties of the computed order (`rank`).',
  })
  position!: number

  @ApiProperty({ type: 'integer', description: PRIORITY_DOC })
  priority!: number

  @ApiProperty({
    type: 'integer',
    description:
      '0-based place in the evaluation order (the first matching rule wins): higher `priority` first, then the most specific rule (regex, longer pattern, more account / amount conditions), then the oldest.',
  })
  rank!: number

  @ApiProperty({ type: Boolean })
  enabled!: boolean

  @ApiProperty(MATCH_TYPE_DOC)
  matchType!: RuleMatchType

  @ApiProperty({ type: String })
  labelPattern!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  accountId!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Inclusive lower bound on the signed amount, in cents.',
  })
  minAmountCents!: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Inclusive upper bound on the signed amount, in cents.',
  })
  maxAmountCents!: number | null

  @ApiProperty({ type: String, format: 'uuid' })
  categoryId!: string

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Merchant name given to matching transactions, when set.',
  })
  merchant!: string | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: COUNTERPART_DOC,
  })
  counterpartAccountId!: string | null

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date
}

export class CreateCategorizationRuleDto {
  @ApiPropertyOptional({ type: Boolean, default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean

  @ApiPropertyOptional({
    type: 'integer',
    default: 0,
    minimum: PRIORITY_MIN,
    maximum: PRIORITY_MAX,
    description: PRIORITY_DOC,
  })
  @IsOptional()
  @IsInt()
  @Min(PRIORITY_MIN)
  @Max(PRIORITY_MAX)
  priority?: number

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

  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  categoryId!: string

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MERCHANT_MAX,
  })
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(MERCHANT_MAX)
  merchant?: string | null

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: COUNTERPART_DOC,
  })
  @IsOptional()
  @IsUUID()
  counterpartAccountId?: string | null
}

/**
 * Partial update: omitted fields are left unchanged; `null` clears the
 * optional conditions and outcomes.
 */
export class UpdateCategorizationRuleDto {
  @ApiPropertyOptional({ type: Boolean })
  @NotNullIfPresent()
  @IsBoolean()
  enabled?: boolean

  @ApiPropertyOptional({
    type: 'integer',
    minimum: PRIORITY_MIN,
    maximum: PRIORITY_MAX,
    description: PRIORITY_DOC,
  })
  @NotNullIfPresent()
  @IsInt()
  @Min(PRIORITY_MIN)
  @Max(PRIORITY_MAX)
  priority?: number

  @ApiPropertyOptional(MATCH_TYPE_DOC)
  @NotNullIfPresent()
  @IsIn(RULE_MATCH_TYPES)
  matchType?: RuleMatchType

  @ApiPropertyOptional({
    type: String,
    minLength: 1,
    maxLength: LABEL_PATTERN_MAX,
  })
  @NotNullIfPresent()
  @IsString()
  @MinLength(1)
  @MaxLength(LABEL_PATTERN_MAX)
  labelPattern?: string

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

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @NotNullIfPresent()
  @IsUUID()
  categoryId?: string

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: MERCHANT_MAX,
  })
  @IsOptional()
  @trim()
  @IsString()
  @MaxLength(MERCHANT_MAX)
  merchant?: string | null

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: COUNTERPART_DOC,
  })
  @IsOptional()
  @IsUUID()
  counterpartAccountId?: string | null
}

export class SuggestCategorizationRuleDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: RAW_LABEL_MAX })
  @IsString()
  @MinLength(1)
  @MaxLength(RAW_LABEL_MAX)
  rawLabel!: string

  @ApiProperty({ type: String, nullable: true, maxLength: MERCHANT_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(MERCHANT_MAX)
  merchant!: string | null

  @ApiProperty({ type: 'integer', description: 'Signed integer cents.' })
  @CentsValidators()
  amountCents!: number

  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  accountId!: string

  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'Category the user filed the transaction under.',
  })
  @IsUUID()
  categoryId!: string
}

/** A proposed rule, ready to be posted to `POST /categorization-rules`. */
export class SuggestedCategorizationRuleDto {
  @ApiProperty({ type: Boolean })
  enabled!: boolean

  @ApiProperty(MATCH_TYPE_DOC)
  matchType!: RuleMatchType

  @ApiProperty({ type: String })
  labelPattern!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  accountId!: string | null

  @ApiProperty({ type: 'integer', nullable: true })
  minAmountCents!: number | null

  @ApiProperty({ type: 'integer', nullable: true })
  maxAmountCents!: number | null

  @ApiProperty({ type: String, format: 'uuid' })
  categoryId!: string

  @ApiProperty({ type: String, nullable: true })
  merchant!: string | null
}

export class ApplyCategorizationRulesResultDto {
  @ApiProperty({
    type: 'integer',
    description:
      'Transactions re-evaluated: uncategorized or categorized by a rule.',
  })
  scanned!: number

  @ApiProperty({
    type: 'integer',
    description: 'Scanned transactions a rule matched.',
  })
  matched!: number

  @ApiProperty({
    type: 'integer',
    description: 'Scanned transactions no rule matched (left for review).',
  })
  unmatched!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Transactions whose category, kind, merchant or review flag changed.',
  })
  updated!: number

  @ApiProperty({
    type: 'integer',
    description: 'Transactions categorized by hand, never overwritten.',
  })
  manualSkipped!: number
}

/**
 * A rule to preview: a new one (appended last) or, with `ruleId`, the edited
 * version of an existing rule, evaluated at that rule's position.
 */
export class PreviewCategorizationRuleDto extends CreateCategorizationRuleDto {
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'Existing rule this body would replace. Omitted: a new rule appended last.',
  })
  @IsOptional()
  @IsUUID()
  ruleId?: string
}
