import { ApiProperty } from '@nestjs/swagger'

/** A dividend Capi found (#1658), to confirm or to refuse. */
export class DividendProposalDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description:
      'The announced dividend: one per account that held the security.',
  })
  announcedId!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string

  @ApiProperty({ type: String })
  accountName!: string

  @ApiProperty({ type: String, example: 'ZZ00MSCIWD03' })
  isin!: string

  @ApiProperty({ type: String })
  securityName!: string

  @ApiProperty({
    type: String,
    format: 'date',
    description: 'Ex-dividend day.',
  })
  exDay!: string

  @ApiProperty({ type: String, format: 'date' })
  paidOn!: string

  @ApiProperty({
    type: String,
    description: 'Held the day before the ex-dividend day, exact.',
  })
  quantity!: string

  @ApiProperty({
    type: String,
    description: 'Per share, before tax, exact, in `currency`.',
  })
  amountPerShare!: string

  @ApiProperty({ type: String, example: 'EUR' })
  currency!: string

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Quantity × amount per share, before tax, in cents; null in another currency than the euro.',
  })
  amountCents!: number | null
}
