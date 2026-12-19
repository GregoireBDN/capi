import { ApiProperty } from '@nestjs/swagger'

/** What a detection run did (`POST /recurring/detect`). */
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
