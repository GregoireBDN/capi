import { ApiProperty } from '@nestjs/swagger'
import { IsBoolean, IsIn } from 'class-validator'
import {
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
} from '#/database/schema/domain-enums'
import {
  NOTIFICATION_FAMILIES,
  type NotificationFamily,
} from './notification-kinds'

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
