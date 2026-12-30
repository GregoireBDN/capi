import { ApiProperty } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator'
import { OWN_WORD_MAX, OWN_WORD_SHOP_MAX } from '#/database/schema'
import { OWN_WORD_KINDS, type OwnWordKind } from '../reading/own-words'

const KIND = {
  enum: OWN_WORD_KINDS,
  enumName: 'AssistantWordKind',
} as const
const THING = 'Its id; the name for a `shop`.'

/** « La salle » is Basic-Fit. */
export class LearnWordDto {
  @ApiProperty({
    type: String,
    maxLength: OWN_WORD_MAX,
    example: 'la salle',
    description: 'As the user says it. Encrypted, never logged.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(OWN_WORD_MAX)
  word!: string

  @ApiProperty(KIND)
  @IsIn(OWN_WORD_KINDS)
  kind!: OwnWordKind

  @ApiProperty({ type: String, description: THING })
  @IsString()
  @IsNotEmpty()
  @MaxLength(OWN_WORD_SHOP_MAX)
  id!: string
}

/** A word the user said the meaning of. */
export class AssistantWordDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, example: 'la salle' })
  word!: string

  @ApiProperty(KIND)
  kind!: OwnWordKind

  @ApiProperty({ type: String, description: THING })
  thing!: string

  @ApiProperty({ type: String, example: 'Basic-Fit' })
  name!: string

  @ApiProperty({
    type: Boolean,
    description: 'What it names is archived: Capi does not read it meanwhile.',
  })
  archived!: boolean
}

export class AssistantWordsDto {
  @ApiProperty({ type: [AssistantWordDto] })
  items!: AssistantWordDto[]
}

export class AssistantShopsDto {
  @ApiProperty({
    type: [String],
    description:
      'What the user pays or subscribes to, by name, the latest first.',
  })
  names!: string[]
}
