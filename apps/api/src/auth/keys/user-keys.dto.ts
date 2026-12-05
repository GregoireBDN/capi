import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import type { AuthenticationResponseJSON } from '@simplewebauthn/server'
import {
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator'
import { PrfField } from '#/auth/passkeys/dto/passkey.dto'

export class UserKeyStatusDto {
  @ApiProperty({
    type: Boolean,
    description:
      'The user has a data key (made at their first password or passkey-with-PRF sign-in).',
  })
  hasKey!: boolean

  @ApiProperty({
    type: Boolean,
    description: 'This session holds the data key.',
  })
  unlocked!: boolean

  @ApiProperty({
    enum: ['none', 'unconfirmed', 'confirmed'],
    description:
      '`unconfirmed`: shown once but not typed back yet; the app keeps asking.',
  })
  recoveryKey!: 'none' | 'unconfirmed' | 'confirmed'

  @ApiProperty({
    type: Number,
    description: 'Passkeys whose PRF output opens the data key.',
  })
  passkeysProtected!: number

  @ApiProperty({ type: Number })
  passkeysTotal!: number
}

export class UnlockUserKeyDto {
  /** One of `password` and `recoveryKey`. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1024)
  @ApiPropertyOptional({ type: String })
  password?: string

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @ApiPropertyOptional({ type: String })
  recoveryKey?: string
}

export class RecoveryKeyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  @ApiProperty({
    type: String,
    description:
      '32 characters in groups of 4 (Crockford base32); case, spaces and dashes ignored.',
    example: 'ABCD-EFGH-JKMN-PQRS-TVWX-YZ01-2345-6789',
  })
  recoveryKey!: string
}

export class ProtectWithPasskeyDto {
  @IsObject()
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description:
      'Result of `startAuthentication()` (AuthenticationResponseJSON).',
  })
  response!: AuthenticationResponseJSON

  @PrfField()
  prf?: string
}
