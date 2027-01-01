import { ApiProperty } from '@nestjs/swagger'
import type { ReceivableState } from '#/common/receivable-state.rules'
import {
  RECEIVABLE_ORIGINS,
  type ReceivableDirection,
  type ReceivableOrigin,
} from '#/database/schema/domain-enums'
import {
  RECEIVABLE_DIRECTION_DOC,
  RECEIVABLE_STATE_DOC,
} from './transaction-docs'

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

  @ApiProperty(RECEIVABLE_STATE_DOC)
  state!: ReceivableState

  @ApiProperty({
    enum: RECEIVABLE_ORIGINS,
    enumName: 'ReceivableOrigin',
    description:
      '`category`: made by the sharing of its category (#1879); `recurring`: by a shared subscription.',
  })
  origin!: ReceivableOrigin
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
