import { ApiProperty } from '@nestjs/swagger'

/** Who a recurring item is shared with, and how (#359). */
export class RecurringShareInfoDto {
  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({ type: 'integer', nullable: true })
  bps!: number | null

  @ApiProperty({ type: 'integer', nullable: true })
  amountCents!: number | null

  @ApiProperty({ type: String, format: 'date', example: '2026-11-13' })
  from!: string
}
