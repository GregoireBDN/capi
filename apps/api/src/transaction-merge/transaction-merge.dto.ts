import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  RECEIVABLE_DIRECTIONS,
  type ReceivableDirection,
} from '#/database/schema/domain-enums'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator'

/** What a bank row may take over from the expected charge it replaces. */
export const MERGE_FIELDS = [
  'category',
  'note',
  'shares',
  'subscription',
  'envelope',
  'receipt',
  'one_off',
] as const
export type MergeField = (typeof MERGE_FIELDS)[number]

/** The fields both sides may hold, with different values. */
export const MERGE_CONFLICT_FIELDS = [
  'category',
  'note',
  'shares',
  'envelope',
  'receipt',
] as const
export type MergeConflictField = (typeof MERGE_CONFLICT_FIELDS)[number]

const MERGE_SIDES = ['expected', 'bank'] as const
export type MergeSide = (typeof MERGE_SIDES)[number]

const MERGE_BLOCKS = ['month_closed', 'both_settled'] as const
export type MergeBlock = (typeof MERGE_BLOCKS)[number]

/** One of the two operations, as its row shows it. */
export class MergeOperationDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    type: String,
    description: 'The subscription’s name, or the bank’s merchant or label.',
  })
  name!: string

  @ApiProperty({ type: String })
  rawLabel!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({ type: 'integer', description: 'Signed integer cents.' })
  amountCents!: number

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({ type: String, nullable: true })
  categoryName!: string | null

  @ApiProperty({ type: String, nullable: true })
  categoryColor!: string | null

  @ApiProperty({ type: String, nullable: true })
  categoryIcon!: string | null
}

/** A bank row that may be the expected charge. */
export class MergeCandidateDto extends MergeOperationDto {
  @ApiProperty({
    type: Boolean,
    description:
      'The bank’s label names the subscription’s merchant. False: only the account, the amount and the days agree.',
  })
  sameMerchant!: boolean
}

/** `GET /transactions/:id/merge`. */
export class MergeCandidatesDto {
  @ApiProperty({ type: MergeOperationDto })
  expected!: MergeOperationDto

  @ApiProperty({
    type: [MergeCandidateDto],
    description:
      'Bank rows of the same account and amount, at most 5 days away, that replace nothing yet; the likeliest first.',
  })
  candidates!: MergeCandidateDto[]
}

/** One value of a field: a category, a person’s share, an envelope, a text. */
export class MergeValueDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The category, the contact, the subscription, the envelope or the note; null for a receipt and « exceptionnelle ».',
  })
  text!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'Positive integer cents: a split part, a share or what the envelope holds of it.',
  })
  amountCents!: number | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Shares only: what was already repaid of it.',
  })
  repaidCents!: number | null

  @ApiProperty({
    enum: RECEIVABLE_DIRECTIONS,
    enumName: 'ReceivableDirection',
    nullable: true,
    description: 'Shares only: who owes.',
  })
  direction!: ReceivableDirection | null

  @ApiProperty({ type: String, nullable: true })
  color!: string | null

  @ApiProperty({ type: String, nullable: true })
  icon!: string | null
}

export class MergeTakeDto {
  @ApiProperty({ enum: MERGE_FIELDS, enumName: 'MergeField' })
  field!: MergeField

  @ApiProperty({
    type: [MergeValueDto],
    description: 'Several for a split category and for several shares.',
  })
  values!: MergeValueDto[]
}

export class MergeConflictDto {
  @ApiProperty({ enum: MERGE_CONFLICT_FIELDS, enumName: 'MergeConflictField' })
  field!: MergeConflictField

  @ApiProperty({ type: [MergeValueDto] })
  expected!: MergeValueDto[]

  @ApiProperty({ type: [MergeValueDto] })
  bank!: MergeValueDto[]
}

/** `GET /transactions/:id/merge/:transactionId`: nothing is written. */
export class MergePreviewDto {
  @ApiProperty({ type: MergeOperationDto })
  expected!: MergeOperationDto

  @ApiProperty({
    type: MergeCandidateDto,
    description: 'The bank row kept: its amount, day and label do not change.',
  })
  kept!: MergeCandidateDto

  @ApiProperty({
    type: [MergeTakeDto],
    description: 'What the bank row takes over from the expected charge.',
  })
  takes!: MergeTakeDto[]

  @ApiProperty({
    type: [MergeConflictDto],
    description: 'Fields both hold with different values: each needs a choice.',
  })
  conflicts!: MergeConflictDto[]

  @ApiProperty({
    enum: MERGE_BLOCKS,
    enumName: 'MergeBlock',
    nullable: true,
    description:
      'Why it cannot be merged: one of the two months is closed, or both have a share already repaid.',
  })
  blockedBy!: MergeBlock | null
}

export class MergeChoiceDto {
  @ApiProperty({ enum: MERGE_CONFLICT_FIELDS, enumName: 'MergeConflictField' })
  @IsIn(MERGE_CONFLICT_FIELDS)
  field!: MergeConflictField

  @ApiProperty({
    enum: MERGE_SIDES,
    enumName: 'MergeSide',
    description: 'Whose value is kept.',
  })
  @IsIn(MERGE_SIDES)
  keep!: MergeSide
}

/** `POST /transactions/:id/merge`. */
export class MergeTransactionDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: 'The bank row that replaces the expected charge.',
  })
  @IsUUID()
  transactionId!: string

  @ApiPropertyOptional({
    type: [MergeChoiceDto],
    description: 'One choice per conflict of the preview; 409 when one misses.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MERGE_CONFLICT_FIELDS.length)
  @ArrayUnique((choice: MergeChoiceDto) => choice.field)
  @ValidateNested({ each: true })
  @Type(() => MergeChoiceDto)
  choices?: MergeChoiceDto[]
}
