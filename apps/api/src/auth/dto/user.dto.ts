import { ApiProperty } from '@nestjs/swagger'

/**
 * The signed-in account (`GET /api/auth/me`, the profile routes). In auth,
 * which `user` imports for its guards (#1151).
 */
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

  /**
   * `admin` may invite (#546); it gives no access to anyone's data.
   * `example`: the request reads the example account (#1538), not the
   * signed-in user's: the apps draw their « Exemple » frame from it.
   */
  @ApiProperty({ enum: ['admin', 'user', 'example'] })
  role!: 'admin' | 'user' | 'example'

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
   * Since when the admin counts this user among the testers (#1523): the
   * apps count nothing for anyone else. Null for everyone else.
   */
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    required: false,
  })
  testerSince!: string | null

  /** When this tester refused the counters (#1523); null when they did not. */
  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    required: false,
  })
  usageRefusedAt!: string | null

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
