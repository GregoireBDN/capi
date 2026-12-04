import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator'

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
  @Matches(/^https:\/\//)
  @MaxLength(2048)
  endpoint!: string

  @ApiProperty({ type: () => PushSubscriptionKeysDto })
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
  @Matches(/^https:\/\//)
  @MaxLength(2048)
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
