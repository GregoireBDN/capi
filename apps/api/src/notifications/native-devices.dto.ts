import { ApiProperty } from '@nestjs/swagger'
import { IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator'
import {
  NATIVE_DEVICE_MODELS,
  NATIVE_PUSH_ENVIRONMENTS,
  type NativeDeviceModel,
  type NativePushEnvironment,
} from './notifications.schema'

/** The phone the installed app runs on, as the app gives it (#1501). */
export class RegisterNativeDeviceDto {
  @ApiProperty({
    type: String,
    description:
      "The device token Apple's push service gave the app, hexadecimal.",
  })
  @IsString()
  @Matches(/^[0-9a-f]{64,200}$/)
  token!: string

  @ApiProperty({ type: String, enum: NATIVE_DEVICE_MODELS })
  @IsIn(NATIVE_DEVICE_MODELS)
  model!: NativeDeviceModel

  @ApiProperty({
    type: String,
    enum: NATIVE_PUSH_ENVIRONMENTS,
    description:
      'Which of Apple’s push services the token belongs to: `production` for the stores and TestFlight, `sandbox` for a development build.',
  })
  @IsIn(NATIVE_PUSH_ENVIRONMENTS)
  environment!: NativePushEnvironment

  @ApiProperty({
    type: String,
    description: 'A name for the phone, e.g. « iPhone ».',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  deviceName!: string
}

/** One phone the installed app notifies. */
export class NativeDeviceDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  deviceName!: string

  @ApiProperty({ type: String, enum: NATIVE_DEVICE_MODELS })
  model!: NativeDeviceModel

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastUsedAt!: string | null
}

/** What « Envoyer un essai » did; `off`: the server holds no Apple key. */
export class TestNativePushResultDto {
  @ApiProperty({ type: String, enum: ['sent', 'gone', 'failed', 'off'] })
  status!: 'sent' | 'gone' | 'failed' | 'off'
}
