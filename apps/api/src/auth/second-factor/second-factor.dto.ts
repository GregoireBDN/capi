import { ApiProperty } from '@nestjs/swagger'
import { IsJWT, IsString, Length, Matches } from 'class-validator'

/** The second step's token, from the password step. */
export class SecondFactorTokenDto {
  @ApiProperty({ description: 'The token answered by `POST /auth/login`.' })
  @IsJWT()
  token!: string
}

export class VerifySecondFactorDto extends SecondFactorTokenDto {
  @ApiProperty({
    description:
      'Six digits (sent by email or shown by the authenticator app), or a recovery code (`xxxxx-xxxxx`).',
    example: '042917',
  })
  @IsString()
  @Length(6, 16)
  code!: string
}

export class TotpCodeDto {
  @ApiProperty({ example: '042917' })
  @IsString()
  @Matches(/^\d{6}$/)
  code!: string
}

/** What the password step answers when a second step is needed. */
export class SecondFactorChallengeDto {
  @ApiProperty({
    description: 'Short-lived (5 minutes): give it back with the code.',
  })
  token!: string
  @ApiProperty({
    description: 'The account has a passkey: Face ID signs in instead.',
  })
  passkey!: boolean
  @ApiProperty({
    description:
      'The account has an authenticator app: its code is asked first.',
  })
  totp!: boolean
  @ApiProperty({ description: 'A code was just sent by email.' })
  emailSent!: boolean
}

export class LoginResultDto {
  @ApiProperty({ required: false, example: true })
  success?: boolean
  @ApiProperty({ required: false, type: SecondFactorChallengeDto })
  secondFactor?: SecondFactorChallengeDto
}

export class EmailCodeSentDto {
  @ApiProperty({
    description:
      'False when one was sent less than 30 seconds ago: that one still works.',
  })
  emailSent!: boolean
}

export class SecondFactorStatusDto {
  @ApiProperty()
  passkeys!: number
  @ApiProperty({ description: 'An authenticator app is set up.' })
  totp!: boolean
  @ApiProperty()
  recoveryCodesLeft!: number
}

export class TotpSetupDto {
  @ApiProperty({ description: 'Base32, for typing into the app by hand.' })
  secret!: string
  @ApiProperty({ description: 'The `otpauth://` link (QR code or tap).' })
  uri!: string
}

export class RecoveryCodesDto {
  @ApiProperty({ type: [String], nullable: true, description: 'Shown once.' })
  recoveryCodes!: string[] | null
}
