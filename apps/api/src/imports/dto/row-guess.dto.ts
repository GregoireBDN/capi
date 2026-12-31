import { ApiProperty } from '@nestjs/swagger'
import type { FollowCadence } from '#/recurring'

/**
 * Written here: this file loads with the imports’ facade, before the
 * recurring domain can.
 */
const CADENCES = ['monthly', 'weekly'] as const satisfies FollowCadence[]

/** An open item a row repays, with what it is. */
export class RowRepaymentLinkDto {
  @ApiProperty({ type: String, format: 'uuid' })
  receivableId!: string

  @ApiProperty({ type: 'integer', description: 'Positive cents.' })
  amountCents!: number

  @ApiProperty({ type: String, description: 'The shared expense.' })
  label!: string
}

/** « Rembourse … ? »: whose repayment a row looks like. */
export class RowRepaymentDto {
  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({
    type: [RowRepaymentLinkDto],
    description: 'Open items adding up exactly to the row.',
  })
  links!: RowRepaymentLinkDto[]
}

/**
 * What Capi thinks a new row is (#1833), computed when the preview is read
 * and never applied: the owner's answer goes in the commit's `rowEdits`.
 */
export class RowGuessDto {
  @ApiProperty({
    type: RowRepaymentDto,
    nullable: true,
    description:
      'Its label holds a contact’s bank words and its amount is exactly some of their open items.',
  })
  repayment!: RowRepaymentDto | null

  @ApiProperty({
    enum: CADENCES,
    enumName: 'FollowCadence',
    nullable: true,
    description:
      'An expense that comes back at the same price and that nobody followed or refused: how often.',
  })
  subscription!: FollowCadence | null
}
