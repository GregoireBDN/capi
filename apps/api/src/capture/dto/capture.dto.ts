import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Transform, Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator'
import { DAY_PATTERN } from '#/common/calendar'
import {
  CAPTURE_SOURCES,
  type CaptureSource,
  PENDING_DOUBTS,
  type PendingDoubt,
} from '#/database/schema'
import { ENTRY_KEY_PATTERN } from '#/common/entry-key'

/** Lines one call may send (a Shortcut sends one, a photo of a bill a few). */
const CAPTURE_LINES_MAX = 20
export const CAPTURE_MERCHANT_MAX = 255
const CAPTURE_CARD_MAX = 100

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value

const SOURCE_DOC = { enum: CAPTURE_SOURCES, enumName: 'CaptureSource' } as const

export class CaptureLineDto {
  @ApiProperty({
    type: String,
    maxLength: 32,
    example: '12,40',
    description:
      'What was paid, as typed: `12,40`, `12.40`, `1 234,56`. A leading `-` is money back (a refund).',
  })
  @IsString()
  @MaxLength(32)
  amount!: string

  @ApiPropertyOptional({
    type: String,
    example: 'EUR',
    description:
      'ISO code, EUR by default. Another currency is kept as typed and the line holds 0 € until it is confirmed.',
  })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Matches(/^[A-Z]{3}$/, { message: '$property must be an ISO currency code' })
  currency?: string

  @ApiProperty({ type: String, minLength: 1, maxLength: CAPTURE_MERCHANT_MAX })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(CAPTURE_MERCHANT_MAX)
  merchant!: string

  @ApiPropertyOptional({
    type: String,
    maxLength: CAPTURE_CARD_MAX,
    description: 'Card or pass the payment used, as the phone names it.',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(CAPTURE_CARD_MAX)
  card?: string

  @ApiProperty(SOURCE_DOC)
  @IsIn(CAPTURE_SOURCES)
  source!: CaptureSource

  @ApiPropertyOptional({
    type: String,
    format: 'date',
    example: '2026-12-13',
    description: 'Day of the payment. Default: today in Europe/Paris.',
  })
  @IsOptional()
  @Matches(DAY_PATTERN, { message: '$property must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  day?: string

  @ApiProperty({
    type: String,
    minLength: 8,
    maxLength: 100,
    description:
      'The sender’s own key for this payment: sending it again creates nothing more.',
  })
  @IsString()
  @Matches(ENTRY_KEY_PATTERN, {
    message: '$property must be 8 to 100 letters, digits or _ . : -',
  })
  key!: string
}

export class CaptureDto {
  @ApiProperty({
    type: [CaptureLineDto],
    minItems: 1,
    maxItems: CAPTURE_LINES_MAX,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(CAPTURE_LINES_MAX)
  @ValidateNested({ each: true })
  @Type(() => CaptureLineDto)
  lines!: CaptureLineDto[]
}

export class CapturedLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    type: Boolean,
    description:
      'False when the key was already sent: nothing new was written.',
  })
  created!: boolean
}

export class CaptureResultDto {
  @ApiProperty({ type: [CapturedLineDto] })
  lines!: CapturedLineDto[]
}

/** Filing a captured line: it leaves « Paiements notés ». */
export class ConfirmCaptureDto {
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'Category to file it in (its kind follows). Omitted: the line keeps its category, if any.',
  })
  @IsOptional()
  @IsUUID()
  categoryId?: string

  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    description:
      'The account the payment came from (#1018). With a card, the card is placed there: its other waiting lines move too, and its next payments land there.',
  })
  @IsOptional()
  @IsUUID()
  accountId?: string
}

/** A line waiting in « Paiements notés ». */
export class CaptureInboxLineDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, format: 'date' })
  day!: string

  @ApiProperty({
    type: Number,
    description: 'Signed cents: negative = paid. 0 for a foreign capture.',
  })
  amountCents!: number

  @ApiProperty({ type: String })
  merchant!: string

  @ApiProperty({ type: String, nullable: true })
  card!: string | null

  @ApiProperty(SOURCE_DOC)
  source!: CaptureSource

  @ApiProperty({
    type: String,
    nullable: true,
    example: '12.400',
    description: 'A foreign capture’s amount as typed (exact decimal).',
  })
  capturedAmount!: string | null

  @ApiProperty({ type: String, nullable: true, example: 'USD' })
  capturedCurrency!: string | null

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  categoryId!: string | null

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  accountId!: string | null

  @ApiProperty({
    type: Boolean,
    description:
      'A card never placed on an account (#1018): the owner is asked which account it pays from.',
  })
  newCard!: boolean

  @ApiProperty({
    enum: PENDING_DOUBTS,
    enumName: 'DeclinedDoubt',
    nullable: true,
    description:
      'Maybe declined (#1865): `paid_again` (the same Apple Pay payment came again within 5 minutes) or `not_at_bank` (a statement covers its day without it). It counts until the owner keeps (`POST /api/capture/:id/keep`) or deletes it.',
  })
  doubt!: PendingDoubt | null
}

export class CaptureInboxDto {
  @ApiProperty({ type: [CaptureInboxLineDto] })
  lines!: CaptureInboxLineDto[]
}
