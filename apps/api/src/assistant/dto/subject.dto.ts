import { ApiProperty } from '@nestjs/swagger'
import { ASSISTANT_QUESTION_MAX } from '@capi/shared/ask-capi'
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator'
import { Type } from 'class-transformer'
import { CalendarDate } from '#/common/calendar-date'
import { Nested } from '#/common/nested'
import { ACCOUNT_TYPES, type AccountType } from '#/database/schema'
import { INTENT_IDS, type IntentId } from '../intents'
import {
  type Measure,
  MEASURES,
  type Rhythm,
  RHYTHMS,
  type Sorting,
  SORTINGS,
} from '../reading/measure'
import { PERIOD_UNITS, type PeriodUnit } from '../reading/period'
import { SEVERAL_MOST } from '../reading/several'

const Nullable = () => ValidateIf((_, value) => value !== null)

const ID_DOC = { type: String, format: 'uuid', nullable: true } as const

export class AssistantPeriodDto {
  @ApiProperty({ type: String, format: 'date' })
  @CalendarDate()
  from!: string

  @ApiProperty({ type: String, format: 'date', description: 'Included.' })
  @CalendarDate()
  to!: string

  @ApiProperty({ enum: PERIOD_UNITS, enumName: 'AssistantPeriodUnit' })
  @IsIn(PERIOD_UNITS)
  unit!: PeriodUnit
}

/** « Courses **et restos** », « tout **sauf le loyer** ». */
export class AssistantOtherThingDto {
  @ApiProperty(ID_DOC)
  @Nullable()
  @IsUUID()
  categoryId!: string | null

  @ApiProperty({ type: String, nullable: true })
  @Nullable()
  @IsString()
  @MaxLength(ASSISTANT_QUESTION_MAX)
  sought!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'Left out of the figure, not added to it.',
  })
  @IsBoolean()
  out!: boolean
}

/** One account, every one of a type, or all of them. */
export class AssistantAccountDto {
  @ApiProperty(ID_DOC)
  @Nullable()
  @IsUUID()
  accountId!: string | null

  @ApiProperty({
    enum: ACCOUNT_TYPES,
    enumName: 'AccountType',
    nullable: true,
    description: '« Mes livrets »: every account of the type.',
  })
  @Nullable()
  @IsIn(ACCOUNT_TYPES)
  accountType!: AccountType | null
}

/**
 * What a question was about: returned with each answer and sent back with
 * the next question, so that « Et en novembre ? » is understood. Nothing of
 * the conversation is kept by the API.
 */
export class AssistantSubjectDto extends AssistantAccountDto {
  @ApiProperty({ enum: INTENT_IDS, enumName: 'AssistantIntent' })
  @IsIn(INTENT_IDS)
  intent!: IntentId

  @ApiProperty(ID_DOC)
  @Nullable()
  @IsUUID()
  categoryId!: string | null

  @ApiProperty(ID_DOC)
  @Nullable()
  @IsUUID()
  personId!: string | null

  @ApiProperty(ID_DOC)
  @Nullable()
  @IsUUID()
  envelopeId!: string | null

  @ApiProperty(ID_DOC)
  @Nullable()
  @IsUUID()
  carId!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The shop or the words looked for.',
  })
  @Nullable()
  @IsString()
  @MaxLength(ASSISTANT_QUESTION_MAX)
  sought!: string | null

  @ApiProperty({
    type: [AssistantOtherThingDto],
    description: 'Named beside the category or the shop.',
  })
  @IsArray()
  @ArrayMaxSize(SEVERAL_MOST)
  @ValidateNested({ each: true })
  @Type(() => AssistantOtherThingDto)
  others!: readonly AssistantOtherThingDto[]

  @ApiProperty({
    enum: MEASURES,
    enumName: 'AssistantMeasure',
    nullable: true,
    description: 'What was asked of the figure: « combien de fois ».',
  })
  @Nullable()
  @IsIn(MEASURES)
  measure!: Measure | null

  @ApiProperty({
    enum: RHYTHMS,
    enumName: 'AssistantRhythm',
    nullable: true,
    description: '« Par mois », « par an ».',
  })
  @Nullable()
  @IsIn(RHYTHMS)
  per!: Rhythm | null

  @ApiProperty({
    enum: SORTINGS,
    enumName: 'AssistantSorting',
    nullable: true,
    description: '« Dans quel magasin », « quel mois ».',
  })
  @Nullable()
  @IsIn(SORTINGS)
  by!: Sorting | null

  @ApiProperty({ type: 'integer', nullable: true, minimum: 0 })
  @Nullable()
  @IsInt()
  @Min(0)
  minCents!: number | null

  @ApiProperty({ type: 'integer', nullable: true, minimum: 0 })
  @Nullable()
  @IsInt()
  @Min(0)
  maxCents!: number | null

  @ApiProperty({ type: AssistantPeriodDto, nullable: true })
  @Nullable()
  @Nested(() => AssistantPeriodDto)
  period!: AssistantPeriodDto | null
}
