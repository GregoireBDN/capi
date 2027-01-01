import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator'
import { CATEGORY_ICON_DOC, type CategoryIcon } from '#/categories'
import { MONTH_PATTERN } from '#/common/calendar'
import { CalendarDate } from '#/common/calendar-date'
import { CONTACT_NAME_MAX } from '#/database/schema'
import {
  DRAFT_AMOUNT_MAX_CENTS,
  DRAFT_ASKS,
  DRAFT_KINDS,
  DRAFT_NAME_MAX,
  WHOLE_BPS,
  type Draft,
  type DraftAsks,
  type DraftKind,
} from '../drafts/draft'

const Nullable = () => ValidateIf((_, value) => value !== null)
const ID_DOC = { type: String, format: 'uuid', nullable: true } as const
const CENTS_DOC = {
  type: 'integer',
  nullable: true,
  minimum: 1,
  maximum: DRAFT_AMOUNT_MAX_CENTS,
} as const

/**
 * What is being prepared (#1675), as far as it was said: returned with the
 * answer and sent back with the next message, since the API keeps nothing of
 * a conversation.
 */
export class AssistantDraftDto implements Draft {
  @ApiProperty({ enum: DRAFT_KINDS, enumName: 'AssistantDraftKind' })
  @IsIn(DRAFT_KINDS)
  kind!: DraftKind

  @ApiProperty({
    enum: DRAFT_ASKS,
    enumName: 'AssistantDraftAsks',
    nullable: true,
    description: 'What the answer asks for; null once nothing is missing.',
  })
  @Nullable()
  @IsIn(DRAFT_ASKS)
  asks!: DraftAsks | null

  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: DRAFT_NAME_MAX,
    description: 'A new envelope’s, or what an operation is called.',
  })
  @Nullable()
  @IsString()
  @MaxLength(DRAFT_NAME_MAX)
  name!: string | null

  @ApiProperty({ ...ID_DOC, description: 'A budget’s.' })
  @Nullable()
  @IsUUID()
  categoryId!: string | null

  @ApiProperty({ ...ID_DOC, description: 'Where money is put aside.' })
  @Nullable()
  @IsUUID()
  envelopeId!: string | null

  @ApiProperty({ ...ID_DOC, description: 'Where it is taken from, if said.' })
  @Nullable()
  @IsUUID()
  accountId!: string | null

  @ApiProperty(CENTS_DOC)
  @Nullable()
  @IsInt()
  @Min(1)
  @Max(DRAFT_AMOUNT_MAX_CENTS)
  amountCents!: number | null

  @ApiProperty({
    type: Boolean,
    description: 'The amount is for each month, until the day is known.',
  })
  @IsBoolean()
  isMonthly!: boolean

  @ApiProperty({ type: Boolean, description: 'An envelope without a target.' })
  @IsBoolean()
  noAmount!: boolean

  @ApiProperty({ type: String, format: 'date', nullable: true })
  @Nullable()
  @CalendarDate()
  dueDate!: string | null

  @ApiProperty({ type: Boolean, description: 'An envelope without a day.' })
  @IsBoolean()
  noDueDate!: boolean

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-12',
    description: 'The month a budget starts; null: this one.',
  })
  @Nullable()
  @Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' })
  from!: string | null

  // Of an operation, its sharing or a repayment (#1929): left out by an app
  // opened before them.

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    nullable: true,
    description: 'The day it was paid.',
  })
  @Nullable()
  @CalendarDate()
  date: string | null = null

  @ApiPropertyOptional({
    type: Boolean,
    nullable: true,
    description: 'Received, or repaid to the user; null: not known yet.',
  })
  @Nullable()
  @IsBoolean()
  isMoneyIn: boolean | null = null

  @ApiPropertyOptional({ type: Boolean, description: 'Shared with someone.' })
  @IsBoolean()
  isShared: boolean = false

  @ApiPropertyOptional({ ...ID_DOC, description: 'Who it is with.' })
  @Nullable()
  @IsUUID()
  personId: string | null = null

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: CONTACT_NAME_MAX,
    description: 'Someone not in the contacts yet.',
  })
  @Nullable()
  @IsString()
  @MaxLength(CONTACT_NAME_MAX)
  personName: string | null = null

  @ApiPropertyOptional({ ...CENTS_DOC, description: 'Their part.' })
  @Nullable()
  @IsInt()
  @Min(1)
  @Max(DRAFT_AMOUNT_MAX_CENTS)
  partCents: number | null = null

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: WHOLE_BPS,
    description: 'Their part, as a fraction (5000 = half).',
  })
  @Nullable()
  @IsInt()
  @Min(1)
  @Max(WHOLE_BPS)
  partBps: number | null = null

  @ApiPropertyOptional({ ...ID_DOC, description: 'The expense shared.' })
  @Nullable()
  @IsUUID()
  transactionId: string | null = null

  @ApiPropertyOptional({ type: Boolean, description: 'All that is owed.' })
  @IsBoolean()
  isAll: boolean = false

  @ApiPropertyOptional({
    type: Boolean,
    nullable: true,
    description: 'Repaid by a transfer, or otherwise; null: not known yet.',
  })
  @Nullable()
  @IsBoolean()
  byTransfer: boolean | null = null
}

/** Someone's part of an expense. */
export class AssistantPreparedShareDto {
  @ApiProperty({ ...ID_DOC, description: 'Null: someone new, by name.' })
  personId!: string | null

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: 'integer', minimum: 1 })
  amountCents!: number
}

/** What a repayment pays back, and how much of it. */
export class AssistantPreparedItemDto {
  @ApiProperty({ type: String, format: 'uuid' })
  receivableId!: string

  @ApiProperty({ type: 'integer', minimum: 1 })
  amountCents!: number
}

/**
 * All that is needed to save it, once nothing is missing. The user saves it
 * with a tap, through the route of its page: the assistant writes nothing.
 */
export class AssistantPreparedDto {
  @ApiProperty({ enum: DRAFT_KINDS, enumName: 'AssistantDraftKind' })
  kind!: DraftKind

  @ApiProperty({
    type: String,
    description: 'The category, the envelope, the operation, or who repays.',
  })
  name!: string

  @ApiProperty({
    ...CATEGORY_ICON_DOC,
    nullable: true,
    description: 'A new envelope’s, like its colour: the others have theirs.',
  })
  icon!: CategoryIcon | null

  @ApiProperty({ type: String, nullable: true, example: '#1baf7a' })
  color!: string | null

  @ApiProperty(ID_DOC)
  categoryId!: string | null

  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'What a new envelope pays for.',
  })
  categoryIds!: string[]

  @ApiProperty(ID_DOC)
  envelopeId!: string | null

  @ApiProperty(ID_DOC)
  accountId!: string | null

  @ApiProperty({ type: String, nullable: true })
  accountName!: string | null

  @ApiProperty({
    ...CENTS_DOC,
    description:
      'A month’s budget, an envelope’s target (null without one), what is put aside, the whole of an operation, or what is repaid.',
  })
  amountCents!: number | null

  @ApiProperty({
    ...CENTS_DOC,
    description: 'What a new envelope takes each month until its day.',
  })
  monthlyCents!: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'The budget in effect.',
  })
  beforeCents!: number | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  dueDate!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-12',
    description: 'The month a budget starts.',
  })
  from!: string | null

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description:
      'The day of an operation, of the expense shared, or of the repayment.',
  })
  date!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'What an operation is called; null: like its category.',
  })
  label!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'An income, or a repayment received.',
  })
  isMoneyIn!: boolean

  @ApiProperty({
    type: [AssistantPreparedShareDto],
    description: 'Who owes what on the expense.',
  })
  shares!: AssistantPreparedShareDto[]

  @ApiProperty({
    type: Boolean,
    description:
      'The sharing of its category: said, not sent, the API applies it.',
  })
  isUsualShare!: boolean

  @ApiProperty({
    ...ID_DOC,
    description:
      'The expense shared, or the transfer that repays (null: otherwise).',
  })
  transactionId!: string | null

  @ApiProperty({
    type: [AssistantPreparedItemDto],
    description: 'What a repayment pays back.',
  })
  items!: AssistantPreparedItemDto[]
}
