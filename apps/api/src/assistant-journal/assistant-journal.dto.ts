import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import { IsDate, IsInt, IsOptional, Max, Min } from 'class-validator'
import {
  ASSISTANT_ACTION_SUBJECTS,
  ASSISTANT_ACTION_VERBS,
  type AssistantActionSubject,
  type AssistantActionVerb,
} from '#/database/schema'

export const JOURNAL_PAGE_MAX = 200

export class AssistantJournalQueryDto {
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  before?: Date

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(JOURNAL_PAGE_MAX)
  limit?: number
}

export class AssistantJournalAccessDto {
  @ApiProperty({
    type: String,
    enum: ['token', 'app'],
    description: 'A personal access token (a key) or a connected app.',
  })
  kind!: 'token' | 'app'

  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    type: String,
    description: 'The key’s name, or the connected app’s.',
  })
  name!: string

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Where a connected app’s sign-in returns (tells which assistant).',
  })
  host!: string | null
}

export class AssistantJournalEntryDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date

  @ApiProperty({
    type: String,
    enum: ASSISTANT_ACTION_SUBJECTS,
    enumName: 'AssistantActionSubject',
  })
  subject!: AssistantActionSubject

  @ApiProperty({
    type: String,
    enum: ASSISTANT_ACTION_VERBS,
    enumName: 'AssistantActionVerb',
  })
  verb!: AssistantActionVerb

  @ApiProperty({ type: 'integer', description: 'How many rows it touched.' })
  rowCount!: number

  @ApiProperty({
    type: [String],
    description: 'Ids of the rows touched, of `subject`’s kind.',
  })
  rowIds!: string[]

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-11',
    description: 'A month review’s month.',
  })
  month!: string | null

  @ApiProperty({ type: () => AssistantJournalAccessDto })
  access!: AssistantJournalAccessDto
}
