import { ApiProperty } from '@nestjs/swagger'
import {
  CATEGORY_ICON_DOC,
  type CategoryIcon,
} from '#/categories/category-icons'
import {
  type RecurringAmountType,
  type RecurringCadence,
  type RecurringDirection,
  type RecurringStatus,
} from '#/database/schema/domain-enums'
import { RecurringShareInfoDto } from './recurring-share.dto'
import {
  RECURRING_OCCURRENCES_SHOWN,
  RECURRING_AMOUNT_RUNS_SHOWN,
  CADENCE_DOC,
  DIRECTION_DOC,
  AMOUNT_TYPE_DOC,
  STATUS_DOC,
  TERM_DOC,
  DATE_DOC,
} from './recurring-docs'

export {
  RECURRING_NAME_MAX,
  RECURRING_NOTES_MAX,
  RECURRING_OCCURRENCES_SHOWN,
  RECURRING_AMOUNT_RUNS_SHOWN,
  RECURRING_CONFIRM_MAX_IDS,
} from './recurring-docs'
export * from './recurring-requests.dto'

export class RecurringOccurrenceDto {
  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty(DATE_DOC)
  date!: string

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number
}

export class RecurringAmountRunDto {
  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number

  @ApiProperty({ ...DATE_DOC, description: 'First occurrence of the run.' })
  from!: string

  @ApiProperty({ ...DATE_DOC, description: 'Last occurrence of the run.' })
  to!: string

  @ApiProperty({ type: 'integer' })
  count!: number
}

export class RecurringItemDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty({ type: String })
  accountName!: string

  @ApiProperty({ type: String, example: 'STREAMFLIX' })
  merchantKey!: string

  @ApiProperty({
    type: String,
    description:
      'Text to search the transactions with (`/transactions?q=`): the merchant as stored, or the merchant key.',
  })
  searchText!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty(DIRECTION_DOC)
  direction!: RecurringDirection

  @ApiProperty(STATUS_DOC)
  status!: RecurringStatus

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({ type: String, nullable: true })
  categorySlug!: string | null

  @ApiProperty({ type: String, nullable: true })
  categoryName!: string | null

  @ApiProperty({ type: String, nullable: true, example: '#7c3aed' })
  categoryColor!: string | null

  @ApiProperty(CATEGORY_ICON_DOC)
  categoryIcon!: CategoryIcon | null

  @ApiProperty({ type: Boolean })
  isFixedCost!: boolean

  @ApiProperty({
    type: Boolean,
    description:
      "Shown in « Abonnements » (#767): set from the `subscriptions` category when created, then the owner's.",
  })
  isSubscription!: boolean

  @ApiProperty({
    ...CADENCE_DOC,
    description: 'Cadence in use: the override, else the detected one.',
  })
  cadence!: RecurringCadence

  @ApiProperty({ ...CADENCE_DOC, description: 'Detected cadence.' })
  detectedCadence!: RecurringCadence

  @ApiProperty({ type: Boolean })
  cadenceOverridden!: boolean

  @ApiProperty(AMOUNT_TYPE_DOC)
  amountType!: RecurringAmountType

  @ApiProperty({
    type: 'integer',
    description:
      "Positive cents: the owner's amount (#767), else the current price (fixed) or median of the recent amounts (variable).",
  })
  typicalAmountCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      "The owner's amount per charge (#767), which `typicalAmountCents` then is; null when it follows the detection.",
  })
  amountOverrideCents!: number | null

  @ApiProperty({
    type: 'integer',
    description:
      "Detected amount per charge (the latest payment for a prepaid item), shown beside the owner's.",
  })
  detectedAmountCents!: number

  @ApiProperty({ type: 'integer', description: 'Latest occurrence.' })
  latestAmountCents!: number

  @ApiProperty({ type: 'integer' })
  minAmountCents!: number

  @ApiProperty({ type: 'integer' })
  maxAmountCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Typical amount × occurrences per year; for a prepaid item, amount × 12 ÷ term (half to even).',
  })
  yearlyCostCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Yearly cost / 12, rounded to the cent; for a prepaid item, amount ÷ term (half to even).',
  })
  monthlyEquivalentCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Price before the latest change (fixed amounts only).',
  })
  previousAmountCents!: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Current − previous price; null without a change.',
  })
  priceChangeCents!: number | null

  @ApiProperty({
    ...DATE_DOC,
    nullable: true,
    description: 'First occurrence at the current price.',
  })
  priceChangedOn!: string | null

  @ApiProperty({
    type: Number,
    example: 0.92,
    description: 'Detection confidence in [0, 1].',
  })
  confidence!: number

  @ApiProperty({
    type: Boolean,
    description:
      'False after 1.5 periods without an occurrence (judged against the latest imported transaction of the account).',
  })
  active!: boolean

  @ApiProperty(DATE_DOC)
  firstSeenDate!: string

  @ApiProperty(DATE_DOC)
  lastSeenDate!: string

  @ApiProperty({ ...DATE_DOC, nullable: true })
  nextExpectedDate!: string | null

  @ApiProperty({ type: 'integer' })
  occurrenceCount!: number

  @ApiProperty({
    type: [RecurringOccurrenceDto],
    description: `The ${RECURRING_OCCURRENCES_SHOWN} latest, newest first.`,
  })
  occurrences!: RecurringOccurrenceDto[]

  @ApiProperty({
    type: [RecurringAmountRunDto],
    description: `Consecutive occurrences of the same amount over the whole history, newest first (at most ${RECURRING_AMOUNT_RUNS_SHOWN}): « 14,99 € d'août à novembre, 4 fois ».`,
  })
  amountRuns!: RecurringAmountRunDto[]

  @ApiProperty({ type: String, nullable: true })
  notes!: string | null

  @ApiProperty({
    ...DATE_DOC,
    nullable: true,
    description:
      'Cancellation date: the first day no charge is expected any more. Null when the item is not cancelled.',
  })
  endedOn!: string | null

  @ApiProperty({
    type: Boolean,
    description:
      '`endedOn` is today or earlier (Europe/Paris): out of the totals, the forecast and the upcoming debits.',
  })
  ended!: boolean

  @ApiProperty({
    ...DATE_DOC,
    nullable: true,
    description:
      'Latest occurrence booked on or after `endedOn` (a cancellation that did not go through); null otherwise.',
  })
  chargedAfterEnd!: string | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'Its cancellation proof in the vault (#948): the link is in clear, the file is not.',
  })
  cancellationProofId!: string | null

  @ApiProperty({
    type: Boolean,
    description:
      "« Créer l'opération à l'avance » (#661): the owner's switch, on by default. Charges are created only for a confirmed monthly or weekly item that is not prepaid (`createsExpectedCharges`): a debit's as an expense, a credit's as an income (#967).",
  })
  createsExpected!: boolean

  @ApiProperty({
    ...DATE_DOC,
    nullable: true,
    description:
      'The first charge of the current plan (#914): an item added by hand, or a plan change. Null otherwise.',
  })
  startsOn!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Credit left with the provider (#914), positive cents, used up by the next charges in order (each one lowered by what is left). Null when none.',
  })
  creditCents!: number | null

  @ApiProperty({
    type: Boolean,
    description:
      'Added by hand and no bank row seen yet (#914): its first bank row is recognised by its amount.',
  })
  awaitingBankRow!: boolean

  @ApiProperty({
    ...TERM_DOC,
    nullable: true,
    description:
      'Prepaid term in months (#314): paid upfront for the term (`typicalAmountCents`, the latest payment). Null for an item charged every period.',
  })
  termMonths!: number | null

  @ApiProperty({
    ...DATE_DOC,
    nullable: true,
    description:
      'Prepaid items: the latest payment + the term (also `nextExpectedDate`). Null otherwise.',
  })
  renewalDate!: string | null

  @ApiProperty({
    type: RecurringShareInfoDto,
    nullable: true,
    description:
      'Shared with a contact (#359): each charge from `from` on gets their share, a rate (`bps`, 5000 = half) or an amount.',
  })
  share!: RecurringShareInfoDto | null

  @ApiProperty({
    type: 'integer',
    description:
      'The owner’s part of `monthlyEquivalentCents` (« ta part 50 % · 4,50 € / mois »); equal to it when not shared.',
  })
  ownMonthlyEquivalentCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'The owner’s part of `yearlyCostCents`.',
  })
  ownYearlyCostCents!: number

  @ApiProperty({
    type: Boolean,
    description:
      'Prepaid items: the renewal is at most 30 days away, the item is not cancelled and the owner has not kept it yet: remind them to keep or cancel it.',
  })
  renewalReminder!: boolean
}

export class PrepaidDeclarationDto {
  @ApiProperty({ type: RecurringItemDto })
  item!: RecurringItemDto

  @ApiProperty({
    ...STATUS_DOC,
    nullable: true,
    description:
      'Status of the item before the declaration; null when it was created (undo: `DELETE /recurring/:id`).',
  })
  previousStatus!: RecurringStatus | null
}

export class FollowTransactionResultDto {
  @ApiProperty({ type: RecurringItemDto })
  item!: RecurringItemDto

  @ApiProperty({
    ...STATUS_DOC,
    nullable: true,
    description: 'Status of the item before; null when it was created.',
  })
  previousStatus!: RecurringStatus | null
}

export class RecurringDetectResultDto {
  @ApiProperty({
    type: 'integer',
    description: 'Series found (active or not).',
  })
  detectedCount!: number

  @ApiProperty({ type: 'integer', description: 'New suggestions.' })
  createdCount!: number

  @ApiProperty({
    type: 'integer',
    description: 'Existing items whose stats were refreshed.',
  })
  updatedCount!: number

  @ApiProperty({
    type: 'integer',
    description: 'Suggestions no longer detected, removed.',
  })
  removedCount!: number

  @ApiProperty({
    type: 'integer',
    description: 'Suggestions waiting for review.',
  })
  suggestedCount!: number
}

export class RecurringConfirmResultDto {
  @ApiProperty({ type: 'integer' })
  confirmedCount!: number
}

export class RecurringTotalDto {
  @ApiProperty({ type: 'integer', description: 'round(yearlyCents / 12).' })
  monthlyCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Sum of the yearly costs of the items.',
  })
  yearlyCents!: number

  @ApiProperty({ type: 'integer' })
  count!: number
}

export class RecurringDebitsSummaryDto extends RecurringTotalDto {
  @ApiProperty({
    type: RecurringTotalDto,
    description: 'Items counted as fixed costs.',
  })
  fixed!: RecurringTotalDto

  @ApiProperty({
    type: RecurringTotalDto,
    description: 'Items not counted as fixed costs.',
  })
  variable!: RecurringTotalDto

  @ApiProperty({
    type: RecurringTotalDto,
    description:
      'Items filed under the `subscriptions` category (also in fixed or variable).',
  })
  subscriptions!: RecurringTotalDto
}

export class RecurringSummaryDto {
  @ApiProperty({
    type: RecurringDebitsSummaryDto,
    description: 'Confirmed, active debits, not cancelled as of today.',
  })
  debits!: RecurringDebitsSummaryDto

  @ApiProperty({
    type: RecurringTotalDto,
    description:
      'Confirmed, active credits (salary, benefits, ...), not ended as of today.',
  })
  credits!: RecurringTotalDto

  @ApiProperty({ type: 'integer', description: 'Suggestions to review.' })
  suggestedCount!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Confirmed items that are inactive and not cancelled (left out of the totals).',
  })
  inactiveCount!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Confirmed items cancelled as of today (`ended`, left out of the totals).',
  })
  endedCount!: number
}
