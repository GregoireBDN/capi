import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { INTENT_IDS, type IntentId } from '../intents'
import { AssistantDraftDto, AssistantPreparedDto } from './draft.dto'
import { AssistantReadDto } from './read.dto'
import { AssistantSubjectDto } from './subject.dto'

/**
 * - `figure`: a title, an amount, maybe a gauge and rows;
 * - `text`: a few words, maybe a page to open;
 * - `choices`: not sure, the user picks what they meant;
 * - `claude`: for the user's own Claude.
 */
export const REPLY_SHAPES = ['figure', 'text', 'choices', 'claude'] as const
export type ReplyShape = (typeof REPLY_SHAPES)[number]

/** What a mark stands for: the kinds of the search, an operation, a shop. */
export const REPLY_KINDS = [
  'page',
  'account',
  'subscription',
  'person',
  'envelope',
  'category',
  'operation',
  'shop',
  'payslip',
  'document',
  'trip',
  'dividend',
  'car',
  'forecast',
  'fact',
] as const
export type ReplyKind = (typeof REPLY_KINDS)[number]

const CENTS = (description: string) =>
  ({ type: 'integer', nullable: true, description }) as const

export class AssistantThingDto {
  @ApiProperty({
    enum: REPLY_KINDS,
    enumName: 'AssistantThingKind',
    description:
      'With `id`, the mark and the page the search gives the same thing. A `trip`, a `car`, a `dividend` and the `forecast` have a mark only, a `fact` not even one: they open what the title opens.',
  })
  kind!: ReplyKind

  @ApiProperty({
    type: String,
    description: 'Its id; the address for a `page`, the name for a `shop`.',
  })
  id!: string
}

export class AssistantRowDto extends AssistantThingDto {
  @ApiProperty({ type: String })
  name!: string

  @ApiProperty(CENTS('Signed cents; null when the row has none.'))
  amountCents!: number | null

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Said without its cents: part of an estimate.',
  })
  wholeEuros?: boolean

  @ApiPropertyOptional({
    type: String,
    example: '84 210 km',
    description: 'What it says in the amount’s place, when it is no amount.',
  })
  words?: string

  @ApiPropertyOptional({
    type: String,
    example: '84 210 km, 9 cts/km',
    description: 'A second line, under the name. Never holds an amount.',
  })
  detail?: string

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'The day of an `operation`, a `document`, a `dividend`.',
  })
  date!: string | null
}

export class AssistantGaugeDto {
  @ApiProperty({ type: 'integer' })
  usedCents!: number

  @ApiProperty({ type: 'integer' })
  totalCents!: number
}

export const CHART_SHAPES = ['bars', 'curve'] as const

export class AssistantMonthDto {
  @ApiProperty({ type: String, example: '2026-11' })
  month!: string

  @ApiProperty(CENTS('Signed cents; null when no statement covers it.'))
  amountCents!: number | null

  @ApiProperty({
    type: Boolean,
    description: 'Its statements are not all there yet.',
  })
  partial!: boolean
}

export class AssistantChartDto {
  @ApiProperty({
    enum: CHART_SHAPES,
    enumName: 'AssistantChartShape',
    description:
      '`bars`: what each month adds; `curve`: what it was worth at its end.',
  })
  shape!: (typeof CHART_SHAPES)[number]

  @ApiProperty({ type: [AssistantMonthDto], description: 'Oldest first.' })
  months!: AssistantMonthDto[]
}

/** The operations a link lists. */
export class AssistantOperationsDto {
  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-11',
    description: 'Null: every month.',
  })
  month!: string | null

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  accountId!: string | null

  @ApiProperty({ type: String, nullable: true })
  q!: string | null

  @ApiProperty({ type: Boolean, description: 'Only the refunds.' })
  refund!: boolean
}

export class AssistantLinkDto {
  @ApiProperty({ type: String, example: 'Budget' })
  label!: string

  @ApiProperty({ type: String, example: '/budget' })
  page!: string

  @ApiProperty({
    type: AssistantOperationsDto,
    nullable: true,
    description: 'What `/transactions` lists once there.',
  })
  operations!: AssistantOperationsDto | null

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-11',
    description:
      'The month (`YYYY-MM`) or the year (`YYYY`) another page opens on; null: the one it picks.',
  })
  period!: string | null
}

export class AssistantChoiceDto {
  @ApiProperty({ enum: INTENT_IDS, enumName: 'AssistantIntent' })
  intent!: IntentId

  @ApiProperty({ type: String, example: 'Mes dépenses' })
  label!: string
}

export class AssistantReplyDto {
  @ApiProperty({ enum: REPLY_SHAPES, enumName: 'AssistantReplyShape' })
  shape!: ReplyShape

  @ApiProperty({
    type: AssistantSubjectDto,
    nullable: true,
    description: 'Sent back with the next question (`previous`).',
  })
  about!: AssistantSubjectDto | null

  @ApiProperty({ type: AssistantReadDto })
  read!: AssistantReadDto

  @ApiProperty({
    type: AssistantThingDto,
    nullable: true,
    description: 'What the title names: its mark.',
  })
  thing!: AssistantThingDto | null

  @ApiProperty({
    type: String,
    description: 'Never holds an amount: « Mode discret » hides those apart.',
  })
  title!: string

  @ApiProperty(CENTS('The figure of the answer.'))
  amountCents!: number | null

  @ApiPropertyOptional({
    type: Boolean,
    description: 'Said without its cents: an estimate, already rounded.',
  })
  wholeEuros?: boolean

  @ApiProperty({
    type: String,
    nullable: true,
    example: '12 fois',
    description:
      'What answers, in the figure’s place, when it is no amount: how many times, a day, a share. The amount, if any, is then said before the caption.',
  })
  words!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'dépensés en décembre',
    description: 'What the figure is.',
  })
  caption!: string | null

  @ApiProperty({ type: AssistantGaugeDto, nullable: true })
  gauge!: AssistantGaugeDto | null

  @ApiProperty({
    type: AssistantChartDto,
    nullable: true,
    description: 'The figure month by month (« sur 6 mois »).',
  })
  chart!: AssistantChartDto | null

  @ApiProperty({ type: [AssistantRowDto] })
  rows!: AssistantRowDto[]

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Aux mêmes dates, du 1er au 12 novembre',
    description: 'What else the answer needs to be understood.',
  })
  note!: string | null

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description:
      'The last day the statements know, when the figure goes further: said once in the conversation, not in each answer.',
  })
  knownUntil!: string | null

  @ApiProperty({ type: AssistantLinkDto, nullable: true })
  link!: AssistantLinkDto | null

  @ApiProperty({
    type: [AssistantChoiceDto],
    description:
      'With the shape `choices`, what to pick from. With another shape, what else it may have been: the answer is likely, not sure.',
  })
  choices!: AssistantChoiceDto[]

  @ApiProperty({
    type: AssistantDraftDto,
    nullable: true,
    description:
      'What is being prepared, sent back with the next message (`draft`).',
  })
  draft!: AssistantDraftDto | null

  @ApiProperty({
    type: AssistantPreparedDto,
    nullable: true,
    description: 'What the user can save with a tap: nothing is missing.',
  })
  prepared!: AssistantPreparedDto | null

  @ApiProperty({
    type: [String],
    description: 'Questions to ask next, understood as they are.',
  })
  followUps!: string[]
}
