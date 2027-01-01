import { ApiProperty } from '@nestjs/swagger'

/** A share or a fund found by its name, ticker or ISIN (#1955). */
export class FoundSecurityDto {
  @ApiProperty({ type: String, example: 'ZZ00MSCIWD03' })
  isin!: string

  @ApiProperty({
    type: String,
    description: "The user's own name for it, else the list's.",
  })
  name!: string

  @ApiProperty({ type: String, nullable: true })
  ticker!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The latest price the user has for it, exact decimal string in euros; null when there is none yet.',
  })
  priceEur!: string | null

  @ApiProperty({ type: String, format: 'date', nullable: true })
  priceDay!: string | null
}
