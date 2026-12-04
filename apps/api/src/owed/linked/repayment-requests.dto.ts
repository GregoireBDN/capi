import { ApiProperty } from '@nestjs/swagger'

/** A shared claim the person still owes, listed in « Demander » (#580). */
export class RequestableClaimDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, description: 'The title the other reads.' })
  title!: string

  @ApiProperty({ type: String, format: 'date' })
  bookedOn!: string

  @ApiProperty({
    type: Number,
    description: 'What is left to repay, integer cents.',
  })
  remainingCents!: number
}

/** « Demander » on a linked person's page (#580). */
export class RepaymentRequestStatusDto {
  @ApiProperty({
    type: () => [RequestableClaimDto],
    description:
      'What the person still owes on shared claims, oldest first; contested ones are left out.',
  })
  claims!: RequestableClaimDto[]

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'The last request to this person.',
  })
  lastRequestedAt!: string | null

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'When the next request may be made, if not now (one every 7 days).',
  })
  nextAllowedAt!: string | null
}
