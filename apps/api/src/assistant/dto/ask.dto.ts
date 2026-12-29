import { ASSISTANT_QUESTION_MAX } from '@capi/shared/ask-capi'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator'
import { INTENT_IDS, type IntentId } from '../intents'
import {
  AssistantAccountDto,
  AssistantPeriodDto,
  AssistantSubjectDto,
} from './subject.dto'

/** What the user changed in how their question was read (#1711). */
export class AssistantInsteadDto {
  @ApiPropertyOptional({ type: AssistantAccountDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AssistantAccountDto)
  account?: AssistantAccountDto

  @ApiPropertyOptional({ type: AssistantPeriodDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AssistantPeriodDto)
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
  @IsOptional()
  @ValidateNested()
  @Type(() => AssistantSubjectDto)
  previous?: AssistantSubjectDto

  @ApiPropertyOptional({
    type: AssistantInsteadDto,
    description:
      'The same question, with another account or other days than it says.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => AssistantInsteadDto)
  instead?: AssistantInsteadDto
}
