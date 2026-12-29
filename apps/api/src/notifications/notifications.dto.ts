import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator'
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
} from '#/database/schema/domain-enums'
import { IsPushServiceEndpoint } from './push-services'
import {
  ENVELOPE_DUE_DAYS_CHOICES,
  EXPECTED_LATE_DAYS_CHOICES,
  THRESHOLD_CENTS_LIMIT,
  THRESHOLD_PERCENT_CHOICES,
  LAST_DAY_OF_MONTH,
  MIN_COUNT_CHOICES,
  NOTIFICATION_FAMILIES,
  type NotificationFamily,
  STALE_AFTER_DAYS_CHOICES,
} from './notification-kinds'

/** The server's Web Push public key (#721). */
export class PushKeyDto {
  @ApiProperty({
    type: String,
    description:
      'The VAPID public key, base64url: the `applicationServerKey` the browser subscribes with.',
  })
  publicKey!: string
}

export class PushSubscriptionKeysDto {
  @ApiProperty({
    type: String,
    description: "The browser's P-256 public key, base64url.",
  })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{40,200}={0,2}$/)
  p256dh!: string

  @ApiProperty({
    type: String,
    description: "The browser's auth secret, base64url.",
  })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{16,64}={0,2}$/)
  auth!: string
}

/** This device's Web Push subscription, as the browser gives it. */
export class SubscribePushDto {
  @ApiProperty({
    type: String,
    description: "The push service's URL for this device.",
  })
  @IsString()
  @MaxLength(2048)
  @IsPushServiceEndpoint()
  endpoint!: string

  @ApiProperty({ type: () => PushSubscriptionKeysDto })
  @IsObject()
  @ValidateNested()
  @Type(() => PushSubscriptionKeysDto)
  keys!: PushSubscriptionKeysDto

  @ApiProperty({
    type: String,
    description: 'A name for the device, e.g. « iPhone ».',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  deviceName!: string
}

/** One device that receives the notifications. */
export class PushDeviceDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  deviceName!: string

  @ApiProperty({
    type: String,
    description: 'The push service URL, to recognise this device.',
  })
  endpoint!: string

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastUsedAt!: string | null
}

/** « Envoyer un essai »: which device. */
export class TestPushDto {
  @ApiProperty({
    type: String,
    description: "The calling device's push service URL.",
  })
  @IsString()
  @MaxLength(2048)
  @IsPushServiceEndpoint()
  endpoint!: string
}

/** What the test did. */
export class TestPushResultDto {
  @ApiProperty({
    type: String,
    enum: ['sent', 'gone', 'failed', 'unknown_device'],
    description:
      '`gone`: the push service says the device unsubscribed (its row is deleted); `unknown_device`: not a device of this user.',
  })
  status!: 'sent' | 'gone' | 'failed' | 'unknown_device'
}

/** One notification's settings in Réglages › Notifications (#722). */
export class NotificationKindSettingDto {
  @ApiProperty({ type: String, description: 'The kind, e.g. `note_my_day`.' })
  kind!: string

  @ApiProperty({ type: String, enum: NOTIFICATION_FAMILIES })
  family!: NotificationFamily

  @ApiProperty({
    type: Boolean,
    description: 'Something sends it already; false = « Bientôt ».',
  })
  live!: boolean

  @ApiProperty({
    type: Boolean,
    description: 'Security: always on, at least by email.',
  })
  locked!: boolean

  @ApiProperty({ type: Boolean })
  enabled!: boolean

  @ApiProperty({ type: String, enum: NOTIFICATION_CHANNELS })
  channel!: NotificationChannel

  @ApiProperty({
    type: Boolean,
    description: 'A reminder: it has a time and days.',
  })
  reminder!: boolean

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'A reminder’s time, minutes after midnight (Paris).',
  })
  remindAtMinute!: number | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'A reminder’s days, bits (1 = Monday … 64 = Sunday).',
  })
  remindDays!: number | null

  @ApiProperty({
    type: Boolean,
    nullable: true,
    description:
      '« Seulement si je n’ai rien noté aujourd’hui » (#723); null = the kind has no such option.',
  })
  onlyIfNothingNoted!: boolean | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      'A monthly reminder’s day, 1–28 (#724); null = not a monthly one.',
  })
  remindDayOfMonth!: number | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      '« Relevé à importer » (#724): after how many days (7, 14, 21, 30, 60, #909); null = no such option.',
  })
  staleAfterDays!: number | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      '« Opérations à revoir » (#724): from how many (1, 10); null = no such option.',
  })
  minCount!: number | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      '« Budget presque atteint » (#725): from what percent of the target (50 to 95 by 5, #910); null = no such option.',
  })
  thresholdPercent!: number | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      '« Fin de mois sous le seuil » (#725): the threshold, signed cents; null = no such option.',
  })
  thresholdCents!: number | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description:
      '« Échéance d’enveloppe »: days before (3, 7, 15, 30, 60); « Prévu » pas arrivé: days of imported data after its day (1, 3, 5, 7, 10) (#725, #909); null = no such option.',
  })
  delayDays!: number | null

  @ApiProperty({
    // `null` listed in the enum so the generated client types it as nullable.
    enum: ['categories', 'accounts', null],
    nullable: true,
    description:
      'What it may be narrowed to (#725); null = nothing. With `scopeIds`.',
  })
  scope!: 'categories' | 'accounts' | null

  @ApiProperty({
    type: String,
    isArray: true,
    description:
      'The categories or accounts chosen (#725); empty = all (or no `scope`).',
  })
  scopeIds!: string[]
}

/** Quiet hours and the daily digest (#721, #722). */
export class NotificationPreferencesDto {
  @ApiProperty({ type: Boolean })
  @IsBoolean()
  quietHoursEnabled!: boolean

  @ApiProperty({ type: Number, description: 'Minutes after midnight (Paris).' })
  @IsInt()
  @Min(0)
  @Max(1439)
  quietStartMinute!: number

  @ApiProperty({ type: Number, description: 'Minutes after midnight (Paris).' })
  @IsInt()
  @Min(0)
  @Max(1439)
  quietEndMinute!: number

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  digestEnabled!: boolean

  @ApiProperty({ type: Number, description: 'Minutes after midnight (Paris).' })
  @IsInt()
  @Min(0)
  @Max(1439)
  digestMinute!: number
}

/** Everything Réglages › Notifications shows but the devices. */
export class NotificationSettingsDto extends NotificationPreferencesDto {
  @ApiProperty({ type: () => NotificationKindSettingDto, isArray: true })
  kinds!: NotificationKindSettingDto[]
}

/** A whole subject on or off (#1645). */
export class SwitchNotificationFamilyDto {
  @ApiProperty({ type: String, enum: NOTIFICATION_FAMILIES })
  @IsIn(NOTIFICATION_FAMILIES)
  family!: NotificationFamily

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  enabled!: boolean
}

/** « Recevoir par », for every notification at once (#1645). */
export class NotificationChannelDto {
  @ApiProperty({ type: String, enum: NOTIFICATION_CHANNELS })
  @IsIn(NOTIFICATION_CHANNELS)
  channel!: NotificationChannel
}

/** One notification's new settings. */
export class UpdateNotificationKindDto {
  @ApiProperty({ type: String })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{0,39}$/)
  kind!: string

  @ApiProperty({ type: Boolean })
  @IsBoolean()
  enabled!: boolean

  @ApiProperty({ type: String, enum: NOTIFICATION_CHANNELS })
  @IsIn(NOTIFICATION_CHANNELS)
  channel!: NotificationChannel

  @ApiProperty({
    type: Number,
    required: false,
    description: 'Reminders only: minutes after midnight (Paris).',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  remindAtMinute?: number

  @ApiProperty({
    type: Number,
    required: false,
    description: 'Reminders only: days as bits (1 = Monday … 64 = Sunday).',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(127)
  remindDays?: number

  @ApiProperty({
    type: Boolean,
    required: false,
    description:
      '« Noter ma journée » only: skipped on a day something was noted by hand.',
  })
  @IsOptional()
  @IsBoolean()
  onlyIfNothingNoted?: boolean

  @ApiProperty({
    type: Number,
    required: false,
    description: 'Monthly reminders only (#724): the day of the month, 1–28.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(LAST_DAY_OF_MONTH)
  remindDayOfMonth?: number

  @ApiProperty({
    type: Number,
    required: false,
    enum: STALE_AFTER_DAYS_CHOICES,
    description: '« Relevé à importer » only (#724): after how many days.',
  })
  @IsOptional()
  @IsIn(STALE_AFTER_DAYS_CHOICES)
  staleAfterDays?: number

  @ApiProperty({
    type: Number,
    required: false,
    enum: MIN_COUNT_CHOICES,
    description: '« Opérations à revoir » only (#724): from how many.',
  })
  @IsOptional()
  @IsIn(MIN_COUNT_CHOICES)
  minCount?: number

  @ApiProperty({
    type: Number,
    required: false,
    enum: THRESHOLD_PERCENT_CHOICES,
    description: '« Budget presque atteint » only (#725): from what percent.',
  })
  @IsOptional()
  @IsIn(THRESHOLD_PERCENT_CHOICES)
  thresholdPercent?: number

  @ApiProperty({
    type: Number,
    required: false,
    description:
      '« Fin de mois sous le seuil » only (#725): the threshold, signed cents.',
  })
  @IsOptional()
  @IsInt()
  @Min(-THRESHOLD_CENTS_LIMIT)
  @Max(THRESHOLD_CENTS_LIMIT)
  thresholdCents?: number

  @ApiProperty({
    type: Number,
    required: false,
    enum: [
      ...new Set([...ENVELOPE_DUE_DAYS_CHOICES, ...EXPECTED_LATE_DAYS_CHOICES]),
    ],
    description:
      '« Échéance d’enveloppe » (3, 7, 15, 30, 60) and « Prévu » pas arrivé (1, 3, 5, 7, 10) only (#725, #909): a delay in days.',
  })
  @IsOptional()
  @IsIn([...ENVELOPE_DUE_DAYS_CHOICES, ...EXPECTED_LATE_DAYS_CHOICES])
  delayDays?: number

  @ApiProperty({
    type: String,
    isArray: true,
    required: false,
    description:
      'Kinds with a `scope` only (#725): the categories or accounts it watches, all of them when empty. Replaces the list.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  scopeIds?: string[]
}

/** « Ne plus recevoir » from an email (#580): the link's three parts. */
export class UnsubscribeDto {
  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  user!: string

  @ApiProperty({ type: String })
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{0,39}$/)
  kind!: string

  @ApiProperty({ type: String, description: 'The link’s signature.' })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  token!: string
}

/** What « Ne plus recevoir » did. */
export class UnsubscribeResultDto {
  @ApiProperty({ type: String })
  kind!: string

  @ApiProperty({
    type: Boolean,
    description:
      'Whether the notification still reaches the phone (it was set to both).',
  })
  stillOnPhone!: boolean
}
