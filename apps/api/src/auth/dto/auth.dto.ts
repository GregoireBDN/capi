import { applyDecorators } from '@nestjs/common'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator'
import {
  EmailField,
  NameField,
  NewPasswordField,
  PasswordField,
  TokenField,
} from './fields'

/** Also revoke every personal access token (MCP, scripts) and connected application (OAuth, #78). */
const RevokeAccessTokensField = () =>
  applyDecorators(
    IsOptional(),
    IsBoolean(),
    ApiPropertyOptional({
      type: Boolean,
      default: false,
      description:
        'Also revoke every personal access token and connected application (remote MCP). Other sessions are always ended.',
    }),
  )

export class RegisterDto {
  @EmailField()
  email!: string

  @NameField()
  name!: string

  @NewPasswordField()
  password!: string
}

export class LoginDto {
  @EmailField()
  email!: string

  @PasswordField()
  password!: string
}

export class ForgotPasswordDto {
  @EmailField()
  email!: string
}

export class VerifyEmailDto {
  @TokenField()
  token!: string
}

export class ResetPasswordDto {
  @TokenField()
  token!: string

  @NewPasswordField()
  password!: string

  @RevokeAccessTokensField()
  revokeAccessTokens?: boolean

  /** Gives the data key back (ADR 0011 B1, #745). */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @ApiPropertyOptional({
    type: String,
    description:
      'The recovery key: the encrypted text stays readable. Without it, a user who has a data key must send `loseEncryptedText` (else 400 `Recovery key needed`).',
  })
  recoveryKey?: string

  @IsOptional()
  @IsBoolean()
  @ApiPropertyOptional({
    type: Boolean,
    default: false,
    description:
      'The user was told that without the recovery key the encrypted text can no longer be read (amounts are kept).',
  })
  loseEncryptedText?: boolean
}

export class ChangePasswordDto {
  @PasswordField()
  currentPassword!: string

  @NewPasswordField()
  newPassword!: string

  @RevokeAccessTokensField()
  revokeAccessTokens?: boolean
}

export class RegistrationStatusDto {
  @ApiProperty({
    type: Boolean,
    description: 'True until the single owner account has been created.',
  })
  open!: boolean
}

export class DemoSignInStatusDto {
  @ApiProperty({
    type: Boolean,
    description:
      'True on a pull request preview that signs in the demo account by itself (#608).',
  })
  available!: boolean
}
