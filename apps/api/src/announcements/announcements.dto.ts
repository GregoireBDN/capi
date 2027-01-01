import { ApiProperty } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator'
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_BODY_MAX,
  ANNOUNCEMENT_IMAGE_MAX_BYTES,
  ANNOUNCEMENT_KINDS,
  ANNOUNCEMENT_PAGES,
  ANNOUNCEMENT_REPEATS,
  ANNOUNCEMENT_SURFACES,
  ANNOUNCEMENT_TITLE_MAX,
  SHOWN_KINDS,
  type AnnouncementAudience,
  type AnnouncementKind,
  type AnnouncementPage,
  type AnnouncementRepeat,
  type AnnouncementSurface,
  type ShownKind,
} from '@capi/shared/announcements'
import { keysOf } from '@capi/shared/usage'
import { DAY_PATTERN } from '#/common/calendar'

const KINDS = keysOf(ANNOUNCEMENT_KINDS)
const AUDIENCES = keysOf(ANNOUNCEMENT_AUDIENCES)
const REPEATS = keysOf(ANNOUNCEMENT_REPEATS)
const PAGES = keysOf(ANNOUNCEMENT_PAGES)
/** Far more people than Capi will ever have. */
const PEOPLE_MAX = 200
/** Base64 of the largest picture, with room for a `data:` prefix. */
const IMAGE_MAX_LENGTH = Math.ceil((ANNOUNCEMENT_IMAGE_MAX_BYTES * 4) / 3) + 64

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value
const given = (_: object, value: unknown) => value !== null

export class AskAnnouncementDto {
  @IsIn(ANNOUNCEMENT_SURFACES)
  @ApiProperty({ enum: ANNOUNCEMENT_SURFACES })
  surface!: AnnouncementSurface

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999)
  @ApiProperty({
    type: 'integer',
    nullable: true,
    required: false,
    description:
      'The major version of iOS, null when the browser does not tell. Left out, « Saisie automatique » is never offered.',
  })
  ios?: number | null
}

/** The admin's own picture, with its shape. */
export class AnnouncementImageDto {
  @ApiProperty({ type: String, description: 'A JPEG as a data URL.' })
  src!: string

  @ApiProperty({ type: 'integer' })
  width!: number

  @ApiProperty({ type: 'integer' })
  height!: number
}

/** What the blue screen shows. */
export class AnnouncementDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({
    enum: SHOWN_KINDS,
    description:
      '`capture` comes by itself (#1866), its `id` always the same one.',
  })
  kind!: ShownKind

  @ApiProperty({ type: String, nullable: true })
  title!: string | null

  @ApiProperty({ type: String, nullable: true })
  body!: string | null

  @ApiProperty({ enum: [...PAGES, null], nullable: true })
  page!: AnnouncementPage | null

  @ApiProperty({ type: AnnouncementImageDto, nullable: true })
  image!: AnnouncementImageDto | null

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Where the phone app is installed from; for `app` only.',
  })
  installUrl!: string | null

  @ApiProperty({
    type: 'integer',
    nullable: true,
    description:
      'For `capture` only: the iOS version to name, the device not telling its own.',
  })
  needsIos!: number | null
}

export class NextAnnouncementDto {
  @ApiProperty({ type: AnnouncementDto, nullable: true })
  announcement!: AnnouncementDto | null
}

export class AnnouncementViewDto {
  @IsBoolean()
  @ApiProperty({
    type: Boolean,
    description: 'True: what it asks is done, it never comes back.',
  })
  done!: boolean
}

export class CreateAnnouncementDto {
  @IsIn(KINDS)
  @ApiProperty({ enum: KINDS })
  kind!: AnnouncementKind

  @Transform(trimmed)
  @ValidateIf(given)
  @IsString()
  @IsNotEmpty()
  @MaxLength(ANNOUNCEMENT_TITLE_MAX)
  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: ANNOUNCEMENT_TITLE_MAX,
    description: 'For a written message (`text`) only, as all up to `image`.',
  })
  title!: string | null

  @Transform(trimmed)
  @ValidateIf(given)
  @IsString()
  @MaxLength(ANNOUNCEMENT_BODY_MAX)
  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: ANNOUNCEMENT_BODY_MAX,
  })
  body!: string | null

  @ValidateIf(given)
  @IsIn(PAGES)
  @ApiProperty({ enum: [...PAGES, null], nullable: true })
  page!: AnnouncementPage | null

  @ValidateIf(given)
  @IsString()
  @IsNotEmpty()
  @MaxLength(IMAGE_MAX_LENGTH)
  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: IMAGE_MAX_LENGTH,
    description:
      'A JPEG (at most 300 KiB, 32 to 1200 px a side) in base64 or as a data URL. Its metadata is dropped.',
  })
  image!: string | null

  @IsIn(AUDIENCES)
  @ApiProperty({ enum: AUDIENCES })
  audience!: AnnouncementAudience

  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(PEOPLE_MAX)
  @IsUUID(undefined, { each: true })
  @ApiProperty({
    type: [String],
    format: 'uuid',
    description: 'Whom it names, for the audience `picked` only.',
  })
  people!: string[]

  @IsIn(REPEATS)
  @ApiProperty({ enum: REPEATS })
  repeat!: AnnouncementRepeat

  @Matches(DAY_PATTERN)
  @ApiProperty({ type: String, format: 'date' })
  startsOn!: string

  @Matches(DAY_PATTERN)
  @ApiProperty({ type: String, format: 'date' })
  endsOn!: string
}

/** A message in the admin's list; its picture has its own route. */
export class AdminAnnouncementDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ enum: KINDS })
  kind!: AnnouncementKind

  @ApiProperty({ type: String, nullable: true })
  title!: string | null

  @ApiProperty({ type: String, nullable: true })
  body!: string | null

  @ApiProperty({ enum: [...PAGES, null], nullable: true })
  page!: AnnouncementPage | null

  @ApiProperty({ type: Boolean })
  hasImage!: boolean

  @ApiProperty({ enum: AUDIENCES })
  audience!: AnnouncementAudience

  @ApiProperty({ enum: REPEATS })
  repeat!: AnnouncementRepeat

  @ApiProperty({ type: String, format: 'date' })
  startsOn!: string

  @ApiProperty({ type: String, format: 'date' })
  endsOn!: string

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  stoppedAt!: string | null

  @ApiProperty({ type: 'integer', description: 'How many people saw it.' })
  seen!: number

  @ApiProperty({
    type: 'integer',
    description: 'How many it is for, those who saw it included.',
  })
  people!: number
}

/** Someone a message can be for, with what is looked at. */
export class AnnouncementPersonDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String, description: 'First name only.' })
  name!: string

  @ApiProperty({ type: Boolean })
  tester!: boolean

  @ApiProperty({ type: Boolean, description: 'Has a « Code anti-oubli ».' })
  hasCode!: boolean

  @ApiProperty({ type: Boolean, description: 'Opened the phone app once.' })
  hasApp!: boolean

  @ApiProperty({ type: Boolean, description: 'Not here for two weeks.' })
  away!: boolean
}

export class AdminAnnouncementsDto {
  @ApiProperty({ type: String, format: 'date', description: 'Europe/Paris.' })
  today!: string

  @ApiProperty({ type: [AdminAnnouncementDto] })
  announcements!: AdminAnnouncementDto[]

  @ApiProperty({ type: [AnnouncementPersonDto] })
  people!: AnnouncementPersonDto[]

  @ApiProperty({
    type: Boolean,
    description: 'Whether the phone app can be installed (`TESTFLIGHT_URL`).',
  })
  installable!: boolean

  @ApiProperty({
    type: Boolean,
    description:
      'Whether « Saisie automatique » is offered by itself on an iPhone (#1866).',
  })
  captureInvite!: boolean
}

export class CaptureInviteSwitchDto {
  @IsBoolean()
  @ApiProperty({ type: Boolean })
  on!: boolean
}
