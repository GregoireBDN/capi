import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator'
import { themeEnum } from '#/user/user.schema'

const THEMES = themeEnum.enumValues

export class UserDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  email!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ enum: ['light', 'dark', 'auto'] })
  theme!: 'light' | 'dark' | 'auto'

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    required: false,
  })
  emailVerifiedAt!: string | null

  /** `admin` may invite (#546); it gives no access to anyone's data. */
  @ApiProperty({ enum: ['admin', 'user'] })
  role!: 'admin' | 'user'

  /**
   * When the testers' notice was read before a first import (#670); null
   * until then, and always for the admin, who never sees it.
   */
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    required: false,
  })
  privacyNoticeSeenAt!: string | null

  /**
   * The terms of use changed since this user accepted them (#761): the app
   * shows them once, until `POST /api/profile/terms`.
   */
  @ApiProperty({ type: Boolean })
  termsToAccept!: boolean

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: string
}

/**
 * Profile changes the owner may make to their own account. Email and password
 * are not here: they only change through the auth flows.
 */
export class UpdateProfileDto {
  @ApiPropertyOptional({ type: String, minLength: 1, maxLength: 255 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name?: string

  @ApiPropertyOptional({ enum: THEMES })
  @IsOptional()
  @IsIn(THEMES)
  theme?: (typeof THEMES)[number]
}
