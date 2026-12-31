import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'
import { OwedCategoryDto } from './owed.dto'
import { ContactRefDto } from './owed-requests.dto'
import { DATE_DOC } from './owed-docs'

/** Most people one category is shared with. */
const PARTS_MAX = 10

const BPS_DOC = {
  type: 'integer',
  minimum: 1,
  maximum: 10000,
  example: 4000,
} as const

const FIRST_OF_MONTH = /^\d{4}-(0[1-9]|1[0-2])-01$/

/** One person's part of a shared category. */
export class CategoryPartDto {
  @ApiProperty({ type: String, format: 'uuid' })
  contactId!: string

  @ApiProperty({ type: String })
  contactName!: string

  @ApiProperty({
    ...BPS_DOC,
    description: 'Their part now, in basis points (4000 = 40 %).',
  })
  bps!: number

  @ApiProperty({
    type: Boolean,
    description: 'It is their usual part, and follows it.',
  })
  usual!: boolean

  @ApiProperty({ ...DATE_DOC, description: 'The first month shared.' })
  from!: string
}

/** A category shared with one person or several (#1879). */
export class SharedCategoryDto {
  @ApiProperty({ type: OwedCategoryDto })
  category!: OwedCategoryDto

  @ApiProperty({ type: [CategoryPartDto] })
  parts!: CategoryPartDto[]

  @ApiProperty({
    ...BPS_DOC,
    minimum: 0,
    description: 'What is left to the owner, in basis points.',
  })
  ownBps!: number
}

export class CategoryPartInputDto extends ContactRefDto {
  @ApiPropertyOptional({
    ...BPS_DOC,
    nullable: true,
    description:
      'Their part of this category; null or left out: their usual one.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  bps?: number | null
}

export class ShareCategoryDto {
  @ApiProperty({
    type: [CategoryPartInputDto],
    maxItems: PARTS_MAX,
    description:
      'Everyone the category is shared with; the others stop. Empty: it is no longer shared. The shares already made stay.',
  })
  @IsArray()
  @ArrayMaxSize(PARTS_MAX)
  @ValidateNested({ each: true })
  @Type(() => CategoryPartInputDto)
  parts!: CategoryPartInputDto[]

  @ApiPropertyOptional({
    ...DATE_DOC,
    description:
      'The first month shared, as its first day, for the people added; the current month (Europe/Paris) by default. The expenses booked from then on are shared at once.',
  })
  @IsOptional()
  @Matches(FIRST_OF_MONTH, { message: 'from must be the first of a month' })
  @IsISO8601({ strict: true })
  from?: string
}
