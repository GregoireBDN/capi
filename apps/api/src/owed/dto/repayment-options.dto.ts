import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsOptional, IsUUID } from 'class-validator'
import {
  RECEIVABLE_DIRECTIONS,
  type ReceivableDirection,
} from '#/database/schema/domain-enums'
import { ChargeAdvanceDto } from './advance.dto'
import { ExpectedRepaymentDto } from './expected.dto'
import {
  ReceivableDto,
  RepaymentContactDto,
  SuggestedLinkDto,
} from './owed.dto'

const DIRECTION_DOC = {
  enum: RECEIVABLE_DIRECTIONS,
  enumName: 'ReceivableDirection',
} as const
const CENTS = (description: string) =>
  ({ type: 'integer', description }) as const

/** What a transfer can repay or pay ahead (`GET /api/receivables/repayment-options`). */
export class RepaymentOptionsDto {
  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  splitId!: string | null

  @ApiProperty({
    ...DIRECTION_DOC,
    description:
      'What it repays: `owed_to_me` for an incoming transfer, `i_owe` for an outgoing one.',
  })
  direction!: ReceivableDirection

  @ApiProperty(CENTS('The transfer line, positive cents.'))
  amountCents!: number

  @ApiProperty(CENTS('Already linked.'))
  linkedCents!: number

  @ApiProperty(CENTS('Still free to link.'))
  availableCents!: number

  @ApiProperty({
    type: [RepaymentContactDto],
    description: 'People with something open in that direction.',
  })
  contacts!: RepaymentContactDto[]

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  contactId!: string | null

  @ApiProperty({
    type: [ReceivableDto],
    description: 'That person’s open items, oldest first.',
  })
  items!: ReceivableDto[]

  @ApiProperty({
    type: [SuggestedLinkDto],
    description:
      'Pre-ticked: the oldest items adding up to the free amount exactly, else the closest without going over.',
  })
  suggestion!: SuggestedLinkDto[]

  @ApiProperty({ type: Boolean })
  exact!: boolean

  @ApiProperty({
    type: [ExpectedRepaymentDto],
    description:
      'Money in only: the person’s shared charges not booked yet, this month and next, with room left to pay ahead (#1038).',
  })
  expected!: ExpectedRepaymentDto[]

  @ApiProperty({
    type: [ChargeAdvanceDto],
    description:
      'What this transfer already paid ahead (#1038), each with its charge.',
  })
  advances!: ChargeAdvanceDto[]
}

/** « C’est un remboursement › »: the transfer, and whose items to list. */
export class RepaymentOptionsQueryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  transactionId!: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'Whose open items to list; by default the contact whose bank words match the label, else the one owed the most.',
  })
  @IsOptional()
  @IsUUID()
  contactId?: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description: 'The part of a split transfer.',
  })
  @IsOptional()
  @IsUUID()
  splitId?: string
}
