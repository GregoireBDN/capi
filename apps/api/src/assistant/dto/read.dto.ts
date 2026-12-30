import { ApiProperty } from '@nestjs/swagger'
import { AssistantAccountDto, AssistantPeriodDto } from './subject.dto'

/** Another account the same question can be asked of. */
export class AssistantOtherAccountDto extends AssistantAccountDto {
  @ApiProperty({ type: String, example: 'Compte courant' })
  name!: string

  @ApiProperty({
    type: String,
    example: 'tous mes comptes',
    description: 'What takes the place of `said` in the question.',
  })
  words!: string
}

/** Other days the same question can be asked on. */
export class AssistantOtherPeriodDto extends AssistantPeriodDto {
  @ApiProperty({ type: String, example: 'Octobre' })
  name!: string

  @ApiProperty({
    type: String,
    example: 'en octobre',
    description: 'What takes the place of `said` in the question.',
  })
  words!: string
}

export class AssistantReadAccountDto {
  @ApiProperty({ type: String, example: 'ma carte resto' })
  said!: string

  @ApiProperty({ type: [AssistantOtherAccountDto] })
  others!: AssistantOtherAccountDto[]
}

export class AssistantReadPeriodDto {
  @ApiProperty({ type: String, example: 'en novembre' })
  said!: string

  @ApiProperty({ type: [AssistantOtherPeriodDto] })
  others!: AssistantOtherPeriodDto[]
}

/**
 * How the question was read, in its own words (#1711): shown on it, so that
 * a figure is never taken for another. Each `said` is in the question as it
 * was sent; what can take its place is asked again with `instead`.
 */
export class AssistantReadDto {
  @ApiProperty({ type: AssistantReadAccountDto, nullable: true })
  account!: AssistantReadAccountDto | null

  @ApiProperty({ type: AssistantReadPeriodDto, nullable: true })
  period!: AssistantReadPeriodDto | null

  @ApiProperty({
    type: [String],
    example: ['en ligne'],
    description: 'What the answer leaves out: Capi cannot tell it apart.',
  })
  unused!: readonly string[]

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'la salle',
    description:
      'What nothing of the user’s is called, when the answer found nothing for it or leaves it out: they can say what it is (`POST /api/assistant/words`), then ask again.',
  })
  unknown!: string | null
}
