import { ApiProperty } from '@nestjs/swagger'

export class AccountEnvelopeDto {
  @ApiProperty({ type: String, format: 'uuid' })
  envelopeId!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: String, nullable: true })
  icon!: string | null

  @ApiProperty({ type: String, nullable: true })
  color!: string | null

  @ApiProperty({ type: Boolean })
  archived!: boolean

  @ApiProperty({ type: 'integer' })
  amountCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Its share of the balance in basis points (« 22 % du solde »); null without a positive balance.',
  })
  shareOfBalance!: number | null
}

export class SplitKeyEntryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  envelopeId!: string

  @ApiProperty({ type: 'integer' })
  basisPoints!: number
}

export class AccountEnvelopesDto {
  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty({ type: 'integer', nullable: true })
  balanceCents!: number | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  balanceDate!: string | null

  @ApiProperty({
    type: [AccountEnvelopeDto],
    description: 'Envelopes holding money here (non-zero), largest first.',
  })
  envelopes!: AccountEnvelopeDto[]

  @ApiProperty({ type: 'integer', description: 'Σ of the envelopes here.' })
  allocatedCents!: number

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      '« Libre »: balance − envelopes; negative when the balance is under its envelopes; null without a balance.',
  })
  freeCents!: number | null

  @ApiProperty({
    type: 'integer',
    description:
      'What is missing to cover the envelopes (« Il manque 150 € »), 0 when covered. Never reduced automatically.',
  })
  shortfallCents!: number

  @ApiProperty({ type: [SplitKeyEntryDto] })
  splitKey!: SplitKeyEntryDto[]

  @ApiProperty({
    type: 'integer',
    description: 'What the key leaves « libre », in basis points.',
  })
  freeBasisPoints!: number
}

export class EnvelopeOfferTransactionDto {
  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: 'integer' })
  amountCents!: number

  @ApiProperty({ type: String })
  label!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  counterpartAccountId!: string | null
}

export class EnvelopeOfferChoiceDto {
  @ApiProperty({ type: String, format: 'uuid' })
  envelopeId!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({
    type: 'integer',
    description:
      'For a saving: its share by the key. For a transfer or an expense: what the envelope holds on the account.',
  })
  amountCents!: number
}

export class EnvelopeOfferDto {
  @ApiProperty({ type: EnvelopeOfferTransactionDto })
  transaction!: EnvelopeOfferTransactionDto

  @ApiProperty({ type: [EnvelopeOfferChoiceDto] })
  envelopes!: EnvelopeOfferChoiceDto[]
}

export class EnvelopeOffersDto {
  @ApiProperty({
    type: [EnvelopeOfferDto],
    description:
      'Savings arrived on an account with a split key, each envelope’s share by the key.',
  })
  savings!: EnvelopeOfferDto[]

  @ApiProperty({
    type: [EnvelopeOfferDto],
    description:
      'Transfers out of an account where envelopes hold money, the envelopes that could follow them.',
  })
  transfers!: EnvelopeOfferDto[]

  @ApiProperty({
    type: [EnvelopeOfferDto],
    description:
      'Expenses in an envelope’s categories on an account where it holds money.',
  })
  expenses!: EnvelopeOfferDto[]
}

export class EnvelopeCategoryPaidDto {
  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({ type: 'integer' })
  paidCents!: number
}

export class EnvelopeMonthItemDto {
  @ApiProperty({ type: String, format: 'uuid' })
  envelopeId!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: String, nullable: true })
  icon!: string | null

  @ApiProperty({ type: String, nullable: true })
  color!: string | null

  @ApiProperty({ type: 'integer', description: 'What it paid this month.' })
  paidCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Put aside so far (what it holds now + what it ever paid).',
  })
  putAsideCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'What it holds now (« Il reste »).',
  })
  leftCents!: number

  @ApiProperty({ type: [EnvelopeCategoryPaidDto] })
  categories!: EnvelopeCategoryPaidDto[]
}

export class EnvelopeMonthDto {
  @ApiProperty({ type: String, example: '2026-10' })
  month!: string

  @ApiProperty({ type: 'integer' })
  paidCents!: number

  @ApiProperty({
    type: [EnvelopeMonthItemDto],
    description: 'Envelopes that paid something this month.',
  })
  envelopes!: EnvelopeMonthItemDto[]
}
