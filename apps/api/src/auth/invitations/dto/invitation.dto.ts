import { applyDecorators } from '@nestjs/common'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import type { RegistrationResponseJSON } from '@simplewebauthn/server'
import {
  IsBoolean,
  IsByteLength,
  IsEmail,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator'
import { NotBreached } from '#/auth/breached-passwords/breached-passwords'
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from '#/auth/auth.constants'
import { PASSKEY_NAME_MAX_LENGTH } from '#/auth/passkeys/passkeys.constants'
import { PrfField } from '#/auth/passkeys/dto/passkey.dto'

/** An invitation code: 43 URL-safe characters; bounded before any hashing. */
const CodeField = () =>
  applyDecorators(
    IsString(),
    MinLength(1),
    MaxLength(128),
    ApiProperty({ type: String, maxLength: 128 }),
  )

export class CreateInvitationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @ApiProperty({ type: String, maxLength: 255 })
  name!: string

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  @ApiPropertyOptional({
    type: String,
    format: 'email',
    description:
      'Where Capi sends the link. Without it, the link is answered once, for the admin to share.',
  })
  email?: string

  @IsOptional()
  @IsBoolean()
  @ApiPropertyOptional({
    type: Boolean,
    default: true,
    description: 'Whether they are a tester (#1523): their use is counted.',
  })
  tester?: boolean
}

export class InvitationDto {
  @ApiProperty({ type: String, format: 'uuid' })
  id!: string

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null for a shared link nobody gave an email to yet.',
  })
  email!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'A link the admin shares, not emailed by Capi.',
  })
  shared!: boolean

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: string

  @ApiProperty({ type: String, format: 'date-time' })
  expiresAt!: string

  @ApiProperty({ enum: ['pending', 'expired'] })
  state!: 'pending' | 'expired'
}

export class IssuedInvitationDto {
  @ApiProperty({ type: InvitationDto })
  invitation!: InvitationDto

  @ApiProperty({
    type: Boolean,
    description:
      'Whether the invitation email went out (false without SMTP or when sending failed: resend it).',
  })
  emailed!: boolean

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'The link to share, answered this once; null for an emailed invitation, whose link the admin never sees.',
  })
  link!: string | null
}

/** The address a shared link's guest gives (#1693). */
const GuestEmailField = () =>
  applyDecorators(
    IsOptional(),
    IsEmail(),
    MaxLength(255),
    ApiPropertyOptional({
      type: String,
      format: 'email',
      description:
        'Needed when the preview gave no email (a shared link); ignored otherwise.',
    }),
  )

export class InvitationCodeDto {
  @CodeField()
  code!: string
}

export class InvitationPasskeyOptionsDto extends InvitationCodeDto {
  @GuestEmailField()
  email?: string
}

export class InvitationPreviewDto {
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Null for a shared link: the guest gives it.',
  })
  email!: string | null

  @ApiProperty({ type: String })
  name!: string

  @ApiProperty({ type: String, nullable: true })
  invitedBy!: string | null

  @ApiProperty({
    type: Boolean,
    description: 'They will be a tester: the page says what is counted.',
  })
  tester!: boolean

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Where the iPhone app is installed from, once it can be.',
  })
  installUrl!: string | null
}

export class AcceptInvitationDto {
  @CodeField()
  code!: string

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @ApiProperty({ type: String, maxLength: 255 })
  name!: string

  @GuestEmailField()
  email?: string

  /** At least one of `password` and `passkey`. */
  @IsOptional()
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH, {
    message: `password must be at least ${PASSWORD_MIN_LENGTH} characters`,
  })
  @IsByteLength(0, PASSWORD_MAX_BYTES, {
    message: `password must be at most ${PASSWORD_MAX_BYTES} bytes`,
  })
  @NotBreached()
  @ApiPropertyOptional({ type: String, minLength: PASSWORD_MIN_LENGTH })
  password?: string

  @IsOptional()
  @IsObject()
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Result of `startRegistration()` (RegistrationResponseJSON).',
  })
  passkey?: RegistrationResponseJSON

  @IsOptional()
  @IsString()
  @MaxLength(PASSKEY_NAME_MAX_LENGTH)
  @ApiPropertyOptional({ type: String, maxLength: PASSKEY_NAME_MAX_LENGTH })
  passkeyName?: string

  @PrfField()
  prf?: string
}
