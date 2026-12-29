import { ApiProperty } from '@nestjs/swagger'
import {
  keysOf,
  USAGE_BLOCKS,
  USAGE_CAUSES,
  USAGE_GESTURES,
  USAGE_PLATFORMS,
  USAGE_SCREENS,
  type UsageBlock,
  type UsageCause,
  type UsageGesture,
  type UsagePlatform,
  type UsageScreen,
} from '@capi/shared/usage'

const DAY = { type: String, format: 'date', example: '2026-12-29' } as const

/** The time a tester had Capi in front of them, one day on one platform. */
export class TesterDayDto {
  @ApiProperty(DAY)
  day!: string

  @ApiProperty({ enum: USAGE_PLATFORMS })
  platform!: UsagePlatform

  @ApiProperty({ type: 'integer' })
  seconds!: number
}

/** What stopped a tester that day. */
export class TesterBlockDto {
  @ApiProperty(DAY)
  day!: string

  @ApiProperty({ enum: keysOf(USAGE_BLOCKS) })
  block!: UsageBlock

  @ApiProperty({ enum: keysOf(USAGE_SCREENS) })
  screen!: UsageScreen

  @ApiProperty({ enum: keysOf(USAGE_CAUSES) })
  cause!: UsageCause

  @ApiProperty({ type: 'integer' })
  times!: number
}

/**
 * A tester as the owner chose to see them (2026-12-29, « Prénom, étape et
 * temps »): never an email, an amount, an account or a file.
 */
export class TesterUsageDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    type: String,
    description: 'The first name, with an initial when two share it.',
  })
  name!: string

  @ApiProperty(DAY)
  invitedOn!: string

  @ApiProperty({
    ...DAY,
    nullable: true,
    description: 'The day they made their account; null while invited.',
  })
  joinedOn!: string | null

  @ApiProperty({
    ...DAY,
    nullable: true,
    description: 'The day their first account was added.',
  })
  figuresOn!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'They refused the counters: no day, no blockage.',
  })
  refused!: boolean

  @ApiProperty({ type: [TesterDayDto] })
  days!: TesterDayDto[]

  @ApiProperty({ type: [TesterBlockDto] })
  blocks!: TesterBlockDto[]
}

/** How many people opened a page or did a gesture in a week: never who. */
export class UsageCountDto {
  @ApiProperty({ ...DAY, description: 'The Monday of the week.' })
  week!: string

  @ApiProperty({ enum: ['screen', 'gesture'] })
  kind!: 'screen' | 'gesture'

  @ApiProperty({ enum: [...keysOf(USAGE_SCREENS), ...keysOf(USAGE_GESTURES)] })
  name!: UsageScreen | UsageGesture

  @ApiProperty({ enum: USAGE_PLATFORMS })
  platform!: UsagePlatform

  @ApiProperty({ type: 'integer' })
  people!: number
}

export class AdminUsageDto {
  @ApiProperty({ ...DAY, description: 'Today in Europe/Paris.' })
  today!: string

  @ApiProperty({ type: [TesterUsageDto] })
  testers!: TesterUsageDto[]

  @ApiProperty({
    type: [UsageCountDto],
    description: 'This week and the one before.',
  })
  counts!: UsageCountDto[]
}
