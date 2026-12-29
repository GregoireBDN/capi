import { ApiProperty } from '@nestjs/swagger'

const ADMIN_USER_STATES = ['active', 'suspended', 'invited'] as const
export type AdminUserState = (typeof ADMIN_USER_STATES)[number]

/**
 * What the admin sees of an account (#560): who, its state, when it last
 * signed in and how many accounts it has. A count, never an amount, a name
 * of an account or any other row of the user (ADR 0009).
 */
export class AdminUserDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description:
      'The user; the invitation itself while a shared link has no user yet.',
  })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null for a shared link nobody gave an email to yet (#1693).',
  })
  email!: string | null

  @ApiProperty({ enum: ['admin', 'user'] })
  role!: 'admin' | 'user'

  @ApiProperty({ enum: ADMIN_USER_STATES })
  state!: AdminUserState

  @ApiProperty({ type: Boolean, description: 'The signed-in admin.' })
  you!: boolean

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastSignInAt!: string | null

  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'How many accounts; null for an invited user.',
  })
  accounts!: number | null

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Since when they are a tester (#1523); null when not one.',
  })
  testerSince!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'A tester who refused the counters: nothing is counted.',
  })
  usageRefused!: boolean

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'The pending invitation of an invited user.',
  })
  invitationId!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'Invited by a link the admin shares (#1693), not by email.',
  })
  invitationShared!: boolean

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  invitationExpiresAt!: string | null

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description:
      'When an invitation never accepted goes by itself: 30 days after it expired (#759).',
  })
  invitationRemovedAt!: string | null
}
