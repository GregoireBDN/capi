import { ApiProperty } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator'
import {
  FEEDBACK_DEVICE_MAX,
  FEEDBACK_KINDS,
  FEEDBACK_PICTURE_MAX_BYTES,
  FEEDBACK_STATES,
  FEEDBACK_TEXT_MAX,
  FEEDBACK_VERSION_MAX,
  type FeedbackKind,
  type FeedbackState,
} from '@capi/shared/feedback'
import {
  keysOf,
  USAGE_PLATFORMS,
  USAGE_SCREENS,
  type UsagePlatform,
  type UsageScreen,
} from '@capi/shared/usage'

const KINDS = keysOf(FEEDBACK_KINDS)
const STATES = keysOf(FEEDBACK_STATES)
const SCREENS = keysOf(USAGE_SCREENS)
/** Base64 of the largest picture, with room for a `data:` prefix. */
const PICTURE_MAX_LENGTH = Math.ceil((FEEDBACK_PICTURE_MAX_BYTES * 4) / 3) + 64
/** Letters, figures and the marks of a version or a model; nothing hidden. */
const PLAIN_NAME = /^[\p{L}\p{N} .,;:×x()+/_-]+$/u

const trimmed = Transform(({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value,
)

/** What a tester sends: at least a text or a picture. */
export class SendFeedbackDto {
  @IsIn(KINDS)
  @ApiProperty({ enum: KINDS })
  kind!: FeedbackKind

  @IsOptional()
  @trimmed
  @IsString()
  @MaxLength(FEEDBACK_TEXT_MAX)
  @ApiProperty({ type: String, required: false, maxLength: FEEDBACK_TEXT_MAX })
  text?: string

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(PICTURE_MAX_LENGTH)
  @ApiProperty({
    type: String,
    required: false,
    maxLength: PICTURE_MAX_LENGTH,
    description:
      'A JPEG of the page (at most 400 KiB) in base64 or as a data URL. Its metadata is dropped.',
  })
  picture?: string

  @IsOptional()
  @IsIn(SCREENS)
  @ApiProperty({ enum: SCREENS, required: false })
  screen?: UsageScreen

  @IsIn(USAGE_PLATFORMS)
  @ApiProperty({ enum: USAGE_PLATFORMS })
  platform!: UsagePlatform

  @IsOptional()
  @MaxLength(FEEDBACK_VERSION_MAX)
  @Matches(PLAIN_NAME)
  @ApiProperty({
    type: String,
    required: false,
    maxLength: FEEDBACK_VERSION_MAX,
    description: 'Capi’s version on the device.',
  })
  appVersion?: string

  @IsOptional()
  @MaxLength(FEEDBACK_DEVICE_MAX)
  @Matches(PLAIN_NAME)
  @ApiProperty({
    type: String,
    required: false,
    maxLength: FEEDBACK_DEVICE_MAX,
    description: 'The model, or the browser and its size.',
  })
  device?: string
}

/** One feedback as the admin reads it; its picture has its own route. */
export class FeedbackDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, description: 'Who sent it.' })
  name!: string

  @ApiProperty({ enum: KINDS })
  kind!: FeedbackKind

  @ApiProperty({ type: String, nullable: true })
  text!: string | null

  @ApiProperty({ type: Boolean })
  hasPicture!: boolean

  @ApiProperty({ enum: [...SCREENS, null], nullable: true })
  screen!: UsageScreen | null

  @ApiProperty({ enum: USAGE_PLATFORMS })
  platform!: UsagePlatform

  @ApiProperty({ type: String, nullable: true })
  appVersion!: string | null

  @ApiProperty({ type: String, nullable: true })
  device!: string | null

  @ApiProperty({ enum: STATES })
  state!: FeedbackState

  @ApiProperty({ type: String, format: 'date-time' })
  sentAt!: string

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  settledAt!: string | null
}

export class FeedbackPictureDto {
  @ApiProperty({
    type: String,
    description: 'The picture as a JPEG data URL.',
  })
  picture!: string
}

export class SetFeedbackStateDto {
  @IsIn(STATES)
  @ApiProperty({ enum: STATES })
  state!: FeedbackState
}
