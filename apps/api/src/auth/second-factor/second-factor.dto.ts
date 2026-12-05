import { ApiProperty } from '@nestjs/swagger'
import { IsJWT, IsString, Length, Matches } from 'class-validator'

/** The second step's token, from the password step. */
export class SecondFactorTokenDto {
  @ApiProperty({
    type: String,
    description: 'The token answered by `POST /auth/login`.',
  })
  @IsJWT()
  token!: string
}

export class VerifySecondFactorDto extends SecondFactorTokenDto {
  @ApiProperty({
    type: String,
    description:
      'Six digits (sent by email or shown by the authenticator app), or a recovery code (`xxxxx-xxxxx`).',
    example: '042917',
  })
  @IsString()
  @Length(6, 16)
  code!: string
}

export class TotpCodeDto {
  @ApiProperty({ type: String, example: '042917' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string
}

/** What the password step answers when a second step is needed. */
export class SecondFactorChallengeDto {
  @ApiProperty({
    type: String,
    description: 'Short-lived (5 minutes): give it back with the code.',
  })
  token!: string
  @ApiProperty({
    type: Boolean,
    description: 'The account has a passkey: Face ID signs in instead.',
  })
  passkey!: boolean
  @ApiProperty({
    type: Boolean,
    description: 'The account has an authenticator app.',
  })
  totp!: boolean
}

export class LoginResultDto {
  @ApiProperty({ type: Boolean, required: false, example: true })
  success?: boolean
  @ApiProperty({ required: false, type: () => SecondFactorChallengeDto })
  secondFactor?: SecondFactorChallengeDto
}

export class EmailCodeSentDto {
  @ApiProperty({
    type: Boolean,
    description:
      'False when one was sent less than 30 seconds ago: that one still works.',
  })
  emailSent!: boolean
  @ApiProperty({
    type: String,
    required: false,
    description:
      'Demo accounts on a demo database without SMTP only (the previews): the code itself.',
  })
  demoCode?: string
}

export class SecondFactorStatusDto {
  @ApiProperty({ type: Number })
  passkeys!: number
  @ApiProperty({
    type: Boolean,
    description: 'An authenticator app is set up.',
  })
  totp!: boolean
  @ApiProperty({ type: Number })
  recoveryCodesLeft!: number
}

export class TotpSetupDto {
  @ApiProperty({
    type: String,
    description: 'Base32, for typing into the app by hand.',
  })
  secret!: string
  @ApiProperty({
    type: String,
    description: 'The `otpauth://` link (QR code or tap).',
  })
  uri!: string
}

export class RecoveryCodesDto {
  @ApiProperty({ type: [String], nullable: true, description: 'Shown once.' })
  recoveryCodes!: string[] | null
}
