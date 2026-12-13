import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  CATEGORY_ICON_DOC,
  type CategoryIcon,
} from '#/categories/category-icons'
import {
  RECEIVABLE_DIRECTIONS,
  type ReceivableDirection,
  type TransactionKind,
} from '#/database/schema/domain-enums'
import { RECEIVABLE_STATES, type ReceivableState } from '#/owed/dto/owed.dto'

import { KIND_DOC } from './transaction-docs'

export {
  TRANSACTIONS_PAGE_LIMIT_DEFAULT,
  TRANSACTIONS_PAGE_LIMIT_MAX,
  BULK_UPDATE_MAX_IDS,
} from './transaction-docs'
export * from './transaction-requests.dto'

export class TransactionCategoryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  slug!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: String, nullable: true, example: '#d97706' })
  color!: string | null

  @ApiProperty(CATEGORY_ICON_DOC)
  icon!: CategoryIcon | null

  @ApiProperty({
    ...KIND_DOC,
    description:
      'Category group: the kind of every transaction and split part filed under it (#368).',
  })
  kind!: TransactionKind
}

export class TransactionSplitDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  categoryId!: string

  @ApiProperty({ type: TransactionCategoryDto })
  category!: TransactionCategoryDto

  @ApiProperty({
    type: 'integer',
    description: 'Signed integer cents, same sign as the transaction.',
  })
  amountCents!: number

  @ApiProperty({
    ...KIND_DOC,
    description:
      'Kind the part counts with: its category’s (#357, #368), so an incoming part in an expense category is a refund of that category and one in an income category is income.',
  })
  kind!: TransactionKind
}

const RECEIVABLE_DIRECTION_DOC = {
  enum: RECEIVABLE_DIRECTIONS,
  enumName: 'ReceivableDirection',
} as const

/** What a contact owes on this expense, or what the owner owes (#359). */
export class TransactionShareDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty(RECEIVABLE_DIRECTION_DOC)
  direction!: ReceivableDirection

  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  splitId!: string | null

  @ApiProperty({ type: 'integer', description: 'Owed, positive cents.' })
  amountCents!: number

  @ApiProperty({ type: 'integer', description: 'Repaid so far.' })
  repaidCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Let go (#437), 0 when nothing was.',
  })
  forgivenCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: '`i_owe`: the whole bill the contact paid.',
  })
  billCents!: number | null

  @ApiProperty({ enum: RECEIVABLE_STATES, enumName: 'ReceivableState' })
  state!: ReceivableState
}

/** Part of this transfer linked as a repayment (#359). */
export class TransactionRepaymentDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  receivableId!: string

  @ApiProperty(RECEIVABLE_DIRECTION_DOC)
  direction!: ReceivableDirection

  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  splitId!: string | null

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number
}

/** « Prépayé 12 mois ? » on a large debit of the review queue (#439). */
export class TransactionPrepaidSuggestionDto {
  @ApiProperty({
    enum: ['renewal', 'first'],
    description:
      '`renewal`: the merchant was charged once about a year before (a yearly fee seen twice); `first`: its first charge.',
  })
  kind!: 'renewal' | 'first'

  @ApiProperty({ type: 'integer', description: 'Suggested term in months.' })
  termMonths!: number

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'The merchant’s charge about a year before (`renewal` only).',
  })
  earlierOn!: string | null
}

/** The confirmed recurring item that follows this expense's series (#784). */
export class TransactionRecurringItemDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({
    enum: ['monthly', 'weekly', 'quarterly', 'yearly'],
    description: 'Its cadence: the owner’s, else the detected one.',
  })
  cadence!: 'monthly' | 'weekly' | 'quarterly' | 'yearly'
}

export class TransactionDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Null only for an expense a contact paid for the owner (`paidByContactId`, « Quelqu’un a payé pour moi »).',
  })
  accountId!: string | null

  @ApiProperty({ type: String, nullable: true })
  accountName!: string | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'The contact who paid this expense for the owner (#359): it holds his part, without an account.',
  })
  paidByContactId!: string | null

  @ApiProperty({ type: String, nullable: true })
  paidByContactName!: string | null

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  importId!: string | null

  @ApiProperty({ type: String, format: 'date', example: '2026-10-31' })
  bookingDate!: string

  @ApiProperty({ type: String, format: 'date', nullable: true })
  valueDate!: string | null

  @ApiProperty({
    type: 'integer',
    description: 'Signed integer cents: negative = money out.',
  })
  amountCents!: number

  @ApiProperty({ type: String })
  rawLabel!: string

  @ApiProperty({ type: String, nullable: true })
  merchant!: string | null

  @ApiProperty({
    ...KIND_DOC,
    description:
      '`transfer` = move between the user’s own accounts, never income or expense.',
  })
  kind!: TransactionKind

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Transfers only (#296): the owner’s other account the money goes to (amount < 0) or comes from (amount > 0).',
  })
  counterpartAccountId!: string | null

  @ApiProperty({ type: String, nullable: true })
  counterpartAccountName!: string | null

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({ type: TransactionCategoryDto, nullable: true })
  category!: TransactionCategoryDto | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Rule that set the category. Null with a category = filed by hand (rules never overwrite it).',
  })
  ruleId!: string | null

  @ApiProperty({ type: Boolean })
  needsReview!: boolean

  @ApiProperty({
    type: Boolean,
    description: 'Exceptional expense or income, excluded from averages.',
  })
  isOneOff!: boolean

  @ApiProperty({ type: String, nullable: true })
  note!: string | null

  @ApiProperty({
    type: Boolean,
    description:
      'Entered by hand (no import), replaced by its bank row on import.',
  })
  manual!: boolean

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'An expected charge (« Prévu », #661): the subscription whose charge Capi created on its day, until the statement brings its bank row.',
  })
  expectedRecurringItemId!: string | null

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'The occurrence an expected charge stands for (#661).',
  })
  expectedOn!: string | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Prepaid subscription this expense pays upfront (#314): counted in its month, left out of averages like a one-off.',
  })
  prepaidItemId!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Term in months of that prepaid subscription.',
  })
  prepaidTermMonths!: number | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Its receipt in the document vault (#889); opening it needs the vault open.',
  })
  receiptId!: string | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Envelope that paid this expense or carried its money with this transfer (#430, ADR 0008).',
  })
  envelopeId!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'What that envelope paid of the expense, or carried with the transfer (positive).',
  })
  envelopeAmountCents!: number | null

  @ApiProperty({
    type: TransactionRecurringItemDto,
    nullable: true,
    description:
      'The confirmed recurring item (not prepaid) whose series this expense belongs to (#784): its account and merchant, or the item it was expected for.',
  })
  recurringItem!: TransactionRecurringItemDto | null

  @ApiPropertyOptional({
    type: TransactionPrepaidSuggestionDto,
    nullable: true,
    description:
      'Rows of the review queue only (#439): a large debit that may be a fee paid for a year, offered as « Prépayé 12 mois ? ».',
  })
  prepaidSuggestion?: TransactionPrepaidSuggestionDto | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Bank amount of an imported row whose amount was corrected by hand; null otherwise.',
  })
  originalAmountCents!: number | null

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description:
      'Bank booking date of an imported row whose date was corrected by hand; null otherwise.',
  })
  originalBookingDate!: string | null

  @ApiProperty({
    type: [TransactionSplitDto],
    description:
      'Parts of a transaction split between categories (empty when not split). They sum to `amountCents`; statistics and budgets count each part in its category.',
  })
  splits!: TransactionSplitDto[]

  @ApiProperty({
    type: [TransactionShareDto],
    description:
      'Who owes what on this expense (#359): statistics count only the owner’s part.',
  })
  shares!: TransactionShareDto[]

  @ApiProperty({
    type: [TransactionRepaymentDto],
    description:
      'Parts of this transfer linked as repayments (#359): neither income nor spending.',
  })
  repayments!: TransactionRepaymentDto[]

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date
}

export class TransactionListDto {
  @ApiProperty({ type: [TransactionDto] })
  items!: TransactionDto[]

  @ApiProperty({
    type: 'integer',
    description: 'Transactions matching the filters, all pages included.',
  })
  total!: number

  @ApiProperty({ type: 'integer' })
  page!: number

  @ApiProperty({ type: 'integer' })
  limit!: number
}
