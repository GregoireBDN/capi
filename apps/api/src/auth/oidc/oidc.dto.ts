import { ApiProperty } from '@nestjs/swagger'
import { PasswordField, ProofField } from '#/auth/dto/fields'
import { OIDC_PROVIDERS, type OidcProvider } from './oidc.schema'

/** The outside accounts this server signs in with (#896). */
export class OidcProvidersDto {
  @ApiProperty({ enum: OIDC_PROVIDERS, enumName: 'OidcProvider', isArray: true })
  providers!: OidcProvider[]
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
}
