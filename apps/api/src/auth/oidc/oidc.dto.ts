import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator'
import { PasswordField, ProofField } from '#/auth/dto/fields'
import { OIDC_PROVIDERS, type OidcProvider } from './oidc.schema'

/** The outside accounts this server signs in with (#896). */
export class OidcProvidersDto {
  @ApiProperty({
    enum: OIDC_PROVIDERS,
    enumName: 'OidcProvider',
    isArray: true,
  })
  providers!: OidcProvider[]
}

/** 32 random bytes or a SHA-256, in base64url. */
const THIRTY_TWO_BYTES = /^[\w-]{43}$/

/** How the trip to the provider starts. */
export class OidcStartQueryDto {
  /** The phone app (#1332): the SHA-256 (base64url) of a secret it keeps. */
  @IsOptional()
  @Matches(THIRTY_TWO_BYTES)
  app?: string

  /**
   * The phone app links an account (#1520) or asks for the picture (#1580)
   * instead of signing in; with `app`.
   */
  @IsOptional()
  @IsIn(['link', 'photo'])
  intent?: 'link' | 'photo'
}

/** The phone app comes for the picture it asked the provider for (#1580). */
export class AppPhotoDto {
  @ApiPropertyOptional({
    type: String,
    description:
      'The phone app: the step it came back from the provider with. The web sends none.',
  })
  @IsOptional()
  @Matches(THIRTY_TWO_BYTES)
  step?: string

  @ApiPropertyOptional({
    type: String,
    description:
      'With `step`: the secret whose SHA-256 the app started the trip with.',
  })
  @IsOptional()
  @Matches(THIRTY_TWO_BYTES)
  verifier?: string
}

/** The provider's picture, to be cut and saved as the account's photo. */
export class OutsidePhotoDto {
  @ApiProperty({
    type: String,
    description: 'The picture as a `data:` address (JPEG, PNG or WebP).',
  })
  image!: string
}

/** The phone app finishes a link it started (#1520). */
export class AppLinkDto {
  @ApiProperty({
    type: String,
    description: 'The step the app came back from the provider with.',
  })
  @Matches(THIRTY_TWO_BYTES)
  step!: string

  @ApiProperty({
    type: String,
    description: 'The secret whose SHA-256 the app started the trip with.',
  })
  @Matches(THIRTY_TWO_BYTES)
  verifier!: string
}

/** Where to send the browser to link an outside account. */
export class OidcStartDto {
  @ApiProperty({ type: String })
  url!: string
}

/** An outside account linked to the signed-in account. */
export class LinkedIdentityDto {
  @ApiProperty({ enum: OIDC_PROVIDERS, enumName: 'OidcProvider' })
  provider!: OidcProvider

  @ApiProperty({ type: String, format: 'date-time' })
  linkedAt!: Date

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastUsedAt!: Date | null
}

/** After the provider: the password opens the session and its data key (ADR 0012). */
export class OidcPasswordDto {
  @PasswordField()
  password!: string

  @ProofField()
  proof?: string

  @ApiPropertyOptional({
    type: String,
    description:
      'The phone app (#1332): the step it came back from the provider with, instead of the browser’s cookie.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  step?: string

  @ApiPropertyOptional({
    type: String,
    description:
      'With `step`: the secret whose SHA-256 the phone app started the trip with.',
  })
  @IsOptional()
  @Matches(THIRTY_TWO_BYTES)
  verifier?: string
}

/** The app page to come back to after Google's Drive consent (#898). */
export class DriveStartDto {
  @ApiProperty({
    type: String,
    example: '/import',
    description:
      'A path of the app (starts with one `/`), at most 512 characters.',
  })
  @IsString()
  @MaxLength(512)
  // One leading slash, no scheme, no backslash or space: always this app.
  @Matches(/^\/(?![/\\])[^\s\\]*$/)
  back!: string
}
