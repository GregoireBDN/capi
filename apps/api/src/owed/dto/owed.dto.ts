import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  ValidateNested,
} from 'class-validator'
import { IsOmittable } from '#/common/omittable'
import {
  CATEGORY_ICON_DOC,
  type CategoryIcon,
} from '#/categories/category-icons'
import {
  RECEIVABLE_ORIGINS,
  type ReceivableDirection,
  type ReceivableOrigin,
} from '#/database/schema/domain-enums'
import {
  ContactLinkInfoDto,
  IncomingLinkDto,
  PendingClaimDto,
  SharedClaimInfoDto,
} from '../linked/linked.dto'
import { ChargeAdvanceDto } from './advance.dto'
import { ExpectedRepaymentDto } from './expected.dto'
import { ContactSharedItemDto } from './shared-item.dto'

export type { RecurringShareInfo } from './shared-item.dto'
export {
  EXPECTED_REPAYMENT_STATUSES,
  ExpectedRepaymentDto,
  type ExpectedRepaymentStatus,
} from './expected.dto'

export {
  LINKS_MAX,
  MATCH_LABEL_MAX,
  MATCH_LABELS_MAX,
  OWED_AMOUNT_MAX_CENTS,
  OWED_NOTE_MAX,
  RECEIVABLE_STATES,
  type ReceivableState,
  SHARES_MAX,
} from './owed-docs'
export * from './owed-requests.dto'
import { LinkItemDto } from './owed-requests.dto'
import {
  CENTS,
  LINKS_MAX,
  DATE_DOC,
  DIRECTION_DOC,
  type ReceivableState,
  STATE_DOC,
} from './owed-docs'

// --- Responses ------------------------------------------------------------

export class ContactDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: [String] })
  matchLabels!: string[]

  @ApiProperty({ type: 'integer', nullable: true })
  repaymentDay!: number | null

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  archivedAt!: Date | null

  @ApiProperty(CENTS('What they owe the owner now (open items).'))
  owedToMeCents!: number

  @ApiProperty(CENTS('What the owner owes them now (open items).'))
  iOweCents!: number

  @ApiProperty({ type: Boolean, description: '« Toujours compenser » (#484).' })
  alwaysOffset!: boolean

  @ApiProperty({ type: Boolean, description: '« Toujours régler d’avance ».' })
  alwaysPayAhead!: boolean

  @ApiProperty({
    type: ContactLinkInfoDto,
    nullable: true,
    description: 'Their link to a Capi user (#561), null when none.',
  })
  link!: ContactLinkInfoDto | null
}

export class OwedCategoryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: String, nullable: true })
  color!: string | null

  @ApiProperty(CATEGORY_ICON_DOC)
  icon!: CategoryIcon | null
}

export class ReceivablePaymentDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  receivableId!: string

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The transfer; null for « Réglé autrement ».',
  })
  transactionId!: string | null

  @ApiProperty(CENTS('Positive cents.'))
  amountCents!: number

  @ApiProperty(DATE_DOC)
  paidOn!: string

  @ApiProperty({ type: String, nullable: true })
  note!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Label of the transfer.',
  })
  label!: string | null

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'The offset (« Compensé ») this repayment is one side of (#484): no transfer then, undone with the offset only.',
  })
  offsetId!: string | null

  @ApiProperty({
    type: Boolean,
    description:
      'Settled by the linked person on their side (#561), mirrored here.',
  })
  mirrored!: boolean
}

export class ReceivableDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty(DIRECTION_DOC)
  direction!: ReceivableDirection

  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  splitId!: string | null

  @ApiProperty({ ...DATE_DOC, description: 'Day of the expense.' })
  bookingDate!: string

  @ApiProperty({ type: String, description: 'Label of the expense.' })
  label!: string

  @ApiProperty({ type: OwedCategoryDto, nullable: true })
  category!: OwedCategoryDto | null

  @ApiProperty(
    CENTS(
      'The expense line (positive cents): what the owner paid for `owed_to_me`, his part for `i_owe`.',
    ),
  )
  expenseCents!: number

  @ApiProperty(CENTS('What is owed on it, positive cents.'))
  amountCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: '`i_owe`: the whole bill the contact paid.',
  })
  billCents!: number | null

  @ApiProperty(CENTS('Repaid so far (linked repayments).'))
  repaidCents!: number

  @ApiProperty(CENTS('Still owed: the share minus what was repaid and let go.'))
  leftCents!: number

  @ApiProperty(STATE_DOC)
  state!: ReceivableState

  @ApiProperty(CENTS('Let go (#437), 0 when nothing was.'))
  forgivenCents!: number

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'When some was last let go; null when nothing is.',
  })
  forgivenAt!: Date | null

  @ApiProperty({ type: String, nullable: true })
  forgivenNote!: string | null

  @ApiProperty({ type: String, nullable: true })
  note!: string | null

  @ApiProperty({
    enum: RECEIVABLE_ORIGINS,
    enumName: 'ReceivableOrigin',
    description: '`recurring`: made from a shared recurring item.',
  })
  origin!: ReceivableOrigin

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  recurringItemId!: string | null

  @ApiProperty({
    type: Boolean,
    description:
      "`i_owe` on an income the owner shares (#950, « Partager ce revenu »): the contact's part of money he received, not a bill they paid.",
  })
  income!: boolean

  @ApiProperty({ type: [ReceivablePaymentDto] })
  payments!: ReceivablePaymentDto[]

  @ApiProperty({
    type: SharedClaimInfoDto,
    nullable: true,
    description: 'Shared with a linked Capi user (#561), null when not.',
  })
  shared!: SharedClaimInfoDto | null
}

export class OwedContactRowDto {
  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty(CENTS('Owed now, in this direction.'))
  owedCents!: number

  @ApiProperty({ type: 'integer', description: 'Open items.' })
  openCount!: number

  @ApiProperty({ ...DATE_DOC, nullable: true })
  oldestOpenDate!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Days since the oldest open item (Europe/Paris).',
  })
  oldestOpenDays!: number | null

  @ApiProperty({
    type: 'integer',
    description:
      'Net position with this person, both directions (#484): what they owe the owner minus what he owes them, signed cents.',
  })
  netCents!: number

  @ApiProperty({
    type: Boolean,
    description: 'Linked to a Capi user (#561).',
  })
  linked!: boolean

  @ApiProperty({
    type: 'integer',
    description:
      'Items they noted that the owner has not answered yet (« Nouveau », #561).',
  })
  newCount!: number
}

export class OwedListDto {
  @ApiProperty(CENTS('Owed now, everyone together.'))
  totalCents!: number

  @ApiProperty({
    type: [OwedContactRowDto],
    description: 'People with something open, most owed first.',
  })
  contacts!: OwedContactRowDto[]

  @ApiProperty({
    type: [OwedContactRowDto],
    description: 'People all settled (« Tout réglé »), by name.',
  })
  settled!: OwedContactRowDto[]
}

export class OffsetProposalDto {
  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty(CENTS('What they owe the owner now.'))
  owedToMeCents!: number

  @ApiProperty(CENTS('What the owner owes them now.'))
  iOweCents!: number

  @ApiProperty(
    CENTS(
      'Settled on each side by the offset: the smaller of the two, 0 when one side is empty.',
    ),
  )
  amountCents!: number

  @ApiProperty({ type: Boolean, description: '« Toujours compenser ».' })
  alwaysOffset!: boolean

  @ApiProperty({
    type: [LinkItemDto],
    description:
      'The items it settles, both directions, oldest first on each side.',
  })
  items!: LinkItemDto[]
}

export class OffsetDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty(CENTS('Settled on each side.'))
  amountCents!: number

  @ApiProperty(DATE_DOC)
  offsetOn!: string

  @ApiProperty({
    type: Boolean,
    description: 'Made by « Toujours compenser », not by a tap.',
  })
  automatic!: boolean
}

export class CreateOffsetDto {
  @ApiPropertyOptional({
    type: [LinkItemDto],
    description:
      'The items to settle (the ones the owner ticked), both directions, adding up to the same amount on each side. Omitted: the oldest open items first, for the smaller of the two totals.',
  })
  @IsOmittable()
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(LINKS_MAX)
  @ValidateNested({ each: true })
  @Type(() => LinkItemDto)
  items?: LinkItemDto[]
}

export class OwedSummaryDto {
  @ApiProperty(DATE_DOC)
  today!: string

  @ApiProperty({ type: String, example: '2026-11' })
  month!: string

  @ApiProperty({ type: OwedListDto, description: '« On me doit ».' })
  owedToMe!: OwedListDto

  @ApiProperty({ type: OwedListDto, description: '« Je dois ».' })
  iOwe!: OwedListDto

  @ApiProperty({
    type: [ExpectedRepaymentDto],
    description:
      'This month’s repayments expected from shared recurring items.',
  })
  expected!: ExpectedRepaymentDto[]

  @ApiProperty({
    type: [OffsetProposalDto],
    description:
      'People who owe the owner and whom he owes too: the offset to propose (« Compenser »), most settled first (#484).',
  })
  offers!: OffsetProposalDto[]

  @ApiProperty({
    type: [IncomingLinkDto],
    description: 'Requests to link, addressed to the owner (#561).',
  })
  linkRequests!: IncomingLinkDto[]
}

export class OwedTotalsDto {
  @ApiProperty(CENTS('Every item, all time.'))
  totalCents!: number

  @ApiProperty(CENTS('Repaid.'))
  repaidCents!: number

  @ApiProperty(CENTS('Let go.'))
  forgivenCents!: number

  @ApiProperty(CENTS('Still open.'))
  openCents!: number
}

export class ContactDirectionDto {
  @ApiProperty({ type: OwedTotalsDto })
  totals!: OwedTotalsDto

  @ApiProperty({ type: [ReceivableDto], description: 'Open, oldest first.' })
  open!: ReceivableDto[]

  @ApiProperty({
    type: [ReceivableDto],
    description: 'Repaid or let go, newest first.',
  })
  history!: ReceivableDto[]
}

export class ContactOwedDto {
  @ApiProperty({ type: ContactDto })
  contact!: ContactDto

  @ApiProperty({
    type: ContactDirectionDto,
    description: '« Il vous doit ».',
  })
  owedToMe!: ContactDirectionDto

  @ApiProperty({
    type: [PendingClaimDto],
    description:
      'What they noted as owed to the user, not linked to an expense of theirs yet (#705), oldest first; counted in `owedToMe` totals.',
  })
  pendingClaims!: PendingClaimDto[]

  @ApiProperty({
    type: ContactDirectionDto,
    description: '« Vous lui devez ».',
  })
  iOwe!: ContactDirectionDto

  @ApiProperty({ type: [ExpectedRepaymentDto] })
  expected!: ExpectedRepaymentDto[]

  @ApiProperty({
    type: [ChargeAdvanceDto],
    description:
      'Paid ahead for a charge whose month is over without it being booked (#1038): money held for them, not counted.',
  })
  heldAdvances!: ChargeAdvanceDto[]

  @ApiProperty({ type: [ContactSharedItemDto] })
  sharedItems!: ContactSharedItemDto[]

  @ApiProperty({
    type: [OffsetDto],
    description: 'Offsets made with them, newest first (#484).',
  })
  offsets!: OffsetDto[]

  @ApiProperty({
    type: OffsetProposalDto,
    nullable: true,
    description:
      'The offset to propose when both sides are open, else null (#484).',
  })
  offer!: OffsetProposalDto | null
}

export class SuggestedLinkDto {
  @ApiProperty({ type: String, format: 'uuid' })
  receivableId!: string

  @ApiProperty(CENTS('Positive cents.'))
  amountCents!: number
}

export class RepaymentContactDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty(CENTS('Open, in the transfer’s direction.'))
  owedCents!: number

  @ApiProperty({
    type: Boolean,
    description: 'Their bank words match the transfer’s label.',
  })
  matched!: boolean
}

export class RepaymentSuggestionDto {
  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty(DATE_DOC)
  bookingDate!: string

  @ApiProperty({ type: String })
  label!: string

  @ApiProperty(CENTS('Signed cents of the transfer.'))
  amountCents!: number

  @ApiProperty(DIRECTION_DOC)
  direction!: ReceivableDirection

  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({ type: [SuggestedLinkDto] })
  links!: SuggestedLinkDto[]

  @ApiProperty({
    type: [ExpectedRepaymentDto],
    description:
      'Money in matching exactly what is left of the person’s shared charges not booked yet (#1038, « Réglé d’avance ? »); `links` is empty then.',
  })
  charges!: ExpectedRepaymentDto[]
}

export class LinkRepaymentResultDto {
  @ApiProperty({ type: [ReceivablePaymentDto] })
  payments!: ReceivablePaymentDto[]

  @ApiProperty(CENTS('Linked by this call.'))
  linkedCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'What is left of the transfer in its own category, null without a transfer.',
  })
  restCents!: number | null
}

export class ReceivableListDto {
  @ApiProperty({ type: [ReceivableDto] })
  items!: ReceivableDto[]
}
