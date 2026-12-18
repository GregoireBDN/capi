import { ApiProperty } from '@nestjs/swagger'
import { IsIn, IsString, IsUUID, MaxLength, MinLength } from 'class-validator'

/** What the « Capi » shortcut may send (#1018). */
export const PHONE_SOURCES = ['apple_pay', 'dictation'] as const
export type PhoneSource = (typeof PHONE_SOURCES)[number]

export const PHONE_TEXT_MAX = 500

/** A payment the « Capi » shortcut sends as text (#1018). */
export class PhoneCaptureDto {
  @ApiProperty({
    type: String,
    minLength: 1,
    maxLength: PHONE_TEXT_MAX,
    example: '8 € café',
    description:
      'Dictation: a phrase, one amount and the merchant (« 8 € café », « café 8 »). Apple Pay: the amount, the merchant and the card, one per line.',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(PHONE_TEXT_MAX)
  text!: string

  @ApiProperty({ enum: PHONE_SOURCES, enumName: 'PhoneCaptureSource' })
  @IsIn(PHONE_SOURCES)
  source!: PhoneSource
}

export class PhoneCaptureResultDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    type: String,
    example: '8,00 € · Café',
    description: 'What was noted, in French, for the phone to show.',
  })
  noted!: string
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

export class UpdateCaptureCardDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  accountId!: string
}
