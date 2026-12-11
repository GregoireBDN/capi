import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator'
import {
  Amount,
  BASIS_POINTS_FULL,
  ENVELOPE_AMOUNT_MAX_CENTS,
  ENVELOPE_ICON_MAX,
  ESTIMATE_LABEL_MAX,
  ESTIMATE_LINES_MAX,
  ICON,
  trim,
  trimToNull,
} from './limits'

/* An envelope's estimate (#940) and what is already paid on it. */

export class EstimateLineInputDto {
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'The line it changes, keeping the expenses paid for it; without one, a line of the same name is kept, else a new line.',
  })
  @IsOptional()
  @IsUUID()
  id?: string

  @ApiProperty({
    type: String,
    minLength: 1,
    maxLength: ESTIMATE_LABEL_MAX,
    example: 'Refuges',
  })
  @trim()
  @IsString()
  @MinLength(1)
  @MaxLength(ESTIMATE_LABEL_MAX)
  label!: string

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    maxLength: ENVELOPE_ICON_MAX,
    description: 'Icon name of the web app (`tent`, `car-front`…).',
  })
  @IsOptional()
  @trimToNull()
  @IsString()
  @MaxLength(ENVELOPE_ICON_MAX)
  @Matches(ICON, { message: '$property must be an icon name' })
  icon?: string | null

  @ApiProperty({
    type: 'integer',
    minimum: 1,
    maximum: ENVELOPE_AMOUNT_MAX_CENTS,
  })
  @Amount(1)
  amountCents!: number
}

/**
 * An envelope's whole estimate (#940): its lines in order and the margin
 * added to them. While it has lines, its target is their sum plus the margin.
 */
export class SetEstimateDto {
  @ApiProperty({
    type: [EstimateLineInputDto],
    maxItems: ESTIMATE_LINES_MAX,
    description:
      'Every line, in order; they replace the old ones. Empty: no estimate any more (the target stays as it was).',
  })
  @IsArray()
  @ArrayMaxSize(ESTIMATE_LINES_MAX)
  @ValidateNested({ each: true })
  @Type(() => EstimateLineInputDto)
  lines!: EstimateLineInputDto[]

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    minimum: 1,
    maximum: BASIS_POINTS_FULL,
    description:
      'Margin added to the lines, in basis points (1 000 = 10 %); null = none.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(BASIS_POINTS_FULL)
  marginBp?: number | null
}

/** An expense paid for an estimate line. */
export class EstimateLinePaymentDto {
  @ApiProperty({ type: String, format: 'uuid' })
  transactionId!: string

  @ApiProperty({ type: String, description: 'Its merchant, else its label.' })
  label!: string

  @ApiProperty({ type: String, format: 'date' })
  bookingDate!: string

  @ApiProperty({
    type: 'integer',
    description: 'The owner’s part of the expense, positive.',
  })
  paidCents!: number

  @ApiProperty({
    type: Boolean,
    description: 'The envelope’s money paid it too (counted once).',
  })
  viaEnvelope!: boolean
}

/** Links an expense to an estimate line (it moves from another line). */
export class LinkLinePaymentDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  lineId!: string

  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  transactionId!: string
}

export class EstimateLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  label!: string

  @ApiProperty({ type: String, nullable: true })
  icon!: string | null

  @ApiProperty({ type: 'integer' })
  amountCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'What its expenses paid (the owner’s part), positive.',
  })
  paidCents!: number

  @ApiProperty({ type: [EstimateLinePaymentDto], description: 'Latest first.' })
  payments!: EstimateLinePaymentDto[]
}

export class EnvelopeEstimateDto {
  @ApiProperty({ type: [EstimateLineDto], description: 'In order.' })
  lines!: EstimateLineDto[]

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description: 'Basis points; null = none.',
  })
  marginBp!: number | null

  @ApiProperty({
    type: 'integer',
    description: 'The margin in cents (rounded).',
  })
  marginCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'Lines + margin: the envelope’s target.',
  })
  totalCents!: number

  @ApiProperty({
    type: 'integer',
    description: 'What the lines’ expenses paid, all lines.',
  })
  paidCents!: number

  @ApiProperty({
    type: 'integer',
    description:
      'Of `paidCents`, what the envelope’s money did not pay: it counts towards the target beside what it holds and what it paid.',
  })
  paidOutsideCents!: number
}
