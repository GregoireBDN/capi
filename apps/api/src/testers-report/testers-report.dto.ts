import { ApiProperty } from '@nestjs/swagger'
import { IsBoolean } from 'class-validator'
import {
  FEEDBACK_KINDS,
  FEEDBACK_STATES,
  type FeedbackState,
} from '@capi/shared/feedback'
import { keysOf } from '@capi/shared/usage'

const COUNT = { type: 'integer' } as const
const DAY = { type: String, format: 'date', example: '2026-12-29' } as const

/** The admin's switch « Claude lit les retours ». */
export class ReportAccessDto {
  @ApiProperty({
    type: Boolean,
    description: "The owner's own account may read the testers' report.",
  })
  @IsBoolean()
  open!: boolean
}

class ReportReadingDto {
  @ApiProperty({ type: String, example: 'ont ouvert Capi cette semaine' })
  did!: string

  @ApiProperty(COUNT)
  people!: number

  @ApiProperty({ ...COUNT, description: 'The people it can be said of.' })
  base!: number

  @ApiProperty(COUNT)
  goal!: number
}

class ReportMinutesDto {
  @ApiProperty(COUNT)
  people!: number

  @ApiProperty(COUNT)
  mean!: number

  @ApiProperty(COUNT)
  least!: number

  @ApiProperty(COUNT)
  most!: number
}

class ReportCauseDto {
  @ApiProperty({ type: String, example: 'Format inconnu' })
  cause!: string

  @ApiProperty({ type: String, example: 'Relevés' })
  page!: string

  @ApiProperty(COUNT)
  times!: number
}

class ReportBlockDto {
  @ApiProperty({ type: String, example: 'Relevé refusé' })
  name!: string

  @ApiProperty(COUNT)
  people!: number

  @ApiProperty(COUNT)
  times!: number

  @ApiProperty({ type: [ReportCauseDto] })
  causes!: ReportCauseDto[]
}

class ReportPeopleDto {
  @ApiProperty({ type: String, example: 'Budget' })
  name!: string

  @ApiProperty(COUNT)
  people!: number
}

/** What a tester sent: never who, never the picture. */
class ReportFeedbackDto {
  @ApiProperty({ type: String, enum: Object.values(FEEDBACK_KINDS) })
  kind!: string

  @ApiProperty({ type: String, nullable: true })
  text!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'A picture came with it, seen on the admin site only.',
  })
  hasPicture!: boolean

  @ApiProperty({ type: String, nullable: true, example: 'Budget' })
  page!: string | null

  @ApiProperty({ type: String, example: 'App' })
  place!: string

  @ApiProperty({ type: String, nullable: true })
  device!: string | null

  @ApiProperty({ type: String, nullable: true })
  appVersion!: string | null

  @ApiProperty({ enum: keysOf(FEEDBACK_STATES) })
  state!: FeedbackState

  @ApiProperty(DAY)
  sentOn!: string
}

export class TestersReportDto {
  @ApiProperty({ ...DAY, description: 'Today in Europe/Paris.' })
  today!: string

  @ApiProperty({ ...COUNT, description: 'The testers, invited ones too.' })
  testers!: number

  @ApiProperty({
    ...COUNT,
    description: 'With an account and counted: the « sur » of what follows.',
  })
  counted!: number

  @ApiProperty({ type: [ReportReadingDto] })
  readings!: ReportReadingDto[]

  @ApiProperty({
    type: ReportMinutesDto,
    description: 'The minutes a person this week, of those who came.',
  })
  minutes!: ReportMinutesDto

  @ApiProperty({
    type: [ReportBlockDto],
    description: 'What stopped them in two weeks, the most people first.',
  })
  blocks!: ReportBlockDto[]

  @ApiProperty({ type: [ReportPeopleDto] })
  pages!: ReportPeopleDto[]

  @ApiProperty({ type: [ReportPeopleDto] })
  gestures!: ReportPeopleDto[]

  @ApiProperty({
    type: [ReportFeedbackDto],
    description: 'What they sent, the newest first.',
  })
  feedback!: ReportFeedbackDto[]
}
