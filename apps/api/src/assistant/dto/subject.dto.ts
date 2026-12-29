import { ApiProperty } from '@nestjs/swagger'
import { ASSISTANT_QUESTION_MAX } from '@capi/shared/ask-capi'
import {
  IsIn,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator'
import { Type } from 'class-transformer'
import { CalendarDate } from '#/common/calendar-date'
import { INTENT_IDS, type IntentId } from '../intents'
import { PERIOD_UNITS, type PeriodUnit } from '../reading/period'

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

/**
 * What a question was about: returned with each answer and sent back with
 * the next question, so that « Et en novembre ? » is understood. Nothing of
 * the conversation is kept by the API.
 */
export class AssistantSubjectDto {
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
  accountId!: string | null

  @ApiProperty(ID_DOC)
  @Nullable()
  @IsUUID()
  personId!: string | null

  @ApiProperty(ID_DOC)
  @Nullable()
  @IsUUID()
  envelopeId!: string | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The shop or the words looked for.',
  })
  @Nullable()
  @IsString()
  @MaxLength(ASSISTANT_QUESTION_MAX)
  sought!: string | null

  @ApiProperty({ type: AssistantPeriodDto, nullable: true })
  @Nullable()
  @ValidateNested()
  @Type(() => AssistantPeriodDto)
  period!: AssistantPeriodDto | null
}
