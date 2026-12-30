import { ApiProperty } from '@nestjs/swagger'
import { IsIn, IsString, IsUUID, MaxLength, MinLength } from 'class-validator'

/**
 * What the shortcuts may send: the « Capi » shortcut (#1018), and the text
 * the share sheet's « Capi · capture » read from an image (#1020).
 */
export const PHONE_SOURCES = [
  'apple_pay',
  'dictation',
  'screenshot',
  'photo',
] as const
export type PhoneSource = (typeof PHONE_SOURCES)[number]

/** A phrase or the Apple Pay text. */
export const PHONE_TEXT_MAX = 500
/** The text of a screenshot or a receipt. */
const IMAGE_TEXT_MAX = 4000

/** A payment the « Capi » shortcut sends as text (#1018). */
export class PhoneCaptureDto {
  @ApiProperty({
    type: String,
    minLength: 1,
    maxLength: IMAGE_TEXT_MAX,
    example: '8 € café',
    description: `Dictation: a phrase, one amount and the merchant (« 8 € café », « café 8 »). Apple Pay: the amount, the merchant and the card, one per line. Both at most ${PHONE_TEXT_MAX} characters. Screenshot or photo: the text iOS read from the image (never the image), a bank app screen or a receipt.`,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(IMAGE_TEXT_MAX)
  text!: string

  @ApiProperty({ enum: PHONE_SOURCES, enumName: 'PhoneCaptureSource' })
  @IsIn(PHONE_SOURCES)
  source!: PhoneSource
}

export class PhoneCaptureResultDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description:
      'The first line noted; null when an image held nothing new, and always null for an image sent with a capture key.',
  })
  id!: string | null

  @ApiProperty({
    type: String,
    example: '8,00 € · Café',
    description: 'What was noted, in French, for the phone to show.',
  })
  noted!: string

  @ApiProperty({
    type: Number,
    description:
      'Payments of an image already in Capi (captured or imported), not noted again. Always 0 with a capture key (#1224): it reads nothing.',
  })
  skipped!: number

  @ApiProperty({
    type: [String],
    description:
      'Lines of an image that gave no payment, to show the owner; never stored.',
  })
  unreadable!: string[]
}

/** A card the Apple Pay shortcut named, and the account it pays from. */
export class CaptureCardDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: String, format: 'uuid' })
  accountId!: string
}

export class CaptureCardsDto {
  @ApiProperty({ type: [CaptureCardDto] })
  cards!: CaptureCardDto[]
}

/** The ways of the phone that already noted a payment (#1781). */
export class CaptureWaysDto {
  @ApiProperty({
    enum: PHONE_SOURCES,
    enumName: 'PhoneCaptureSource',
    isArray: true,
    description:
      'Each way Capi received at least one payment by, once and for all.',
  })
  sources!: PhoneSource[]
}

export class UpdateCaptureCardDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  accountId!: string
}
