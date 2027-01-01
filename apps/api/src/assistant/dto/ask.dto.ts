import { ASSISTANT_QUESTION_MAX } from '@capi/shared/ask-capi'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator'
import { Nested } from '#/common/nested'
import { IsOmittable } from '#/common/omittable'
import { INTENT_IDS, type IntentId } from '../intents'
import { AssistantDraftDto } from './draft.dto'
import {
  AssistantAccountDto,
  AssistantPeriodDto,
  AssistantSubjectDto,
} from './subject.dto'

/** What the user changed in how their question was read (#1711). */
export class AssistantInsteadDto {
  @ApiPropertyOptional({ type: AssistantAccountDto })
  @IsOmittable()
  @Nested(() => AssistantAccountDto)
  account?: AssistantAccountDto

  @ApiPropertyOptional({ type: AssistantPeriodDto })
  @IsOmittable()
  @Nested(() => AssistantPeriodDto)
  period?: AssistantPeriodDto
}

export class AskAssistantDto {
  @ApiProperty({
    type: String,
    maxLength: ASSISTANT_QUESTION_MAX,
    example: 'Combien j’ai dépensé en courses ce mois-ci ?',
    description: 'In the user’s words. Never stored, never logged.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(ASSISTANT_QUESTION_MAX)
  question!: string

  @ApiPropertyOptional({
    enum: INTENT_IDS,
    enumName: 'AssistantIntent',
    description:
      'The choice the user made when the assistant was not sure: the same question, taken as this request.',
  })
  @IsOptional()
  @IsIn(INTENT_IDS)
  intent?: IntentId

  @ApiPropertyOptional({
    type: AssistantSubjectDto,
    description: '`about` of the previous answer, for « Et en novembre ? ».',
  })
  @IsOmittable()
  @Nested(() => AssistantSubjectDto)
  previous?: AssistantSubjectDto

  @ApiPropertyOptional({
    type: AssistantInsteadDto,
    description:
      'The same question, with another account or other days than it says.',
  })
  @IsOmittable()
  @Nested(() => AssistantInsteadDto)
  instead?: AssistantInsteadDto

  @ApiPropertyOptional({
    type: AssistantDraftDto,
    description:
      '`draft` of the previous answer, which the question may complete.',
  })
  @IsOmittable()
  @Nested(() => AssistantDraftDto)
  draft?: AssistantDraftDto
}
