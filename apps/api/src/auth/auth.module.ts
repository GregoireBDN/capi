import { ProofOfWorkService } from '#/auth/proof-of-work/proof-of-work.service'
import { SignInFailures } from '#/auth/proof-of-work/sign-in-failures'
import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { AccessTokenAuditHook } from '#/auth/access-tokens/access-token-audit.hook'
import { AccessTokensController } from '#/auth/access-tokens/access-tokens.controller'
import { AccessTokensService } from '#/auth/access-tokens/access-tokens.service'
import { AuthController } from '#/auth/auth.controller'
import { AuthService } from '#/auth/auth.service'
import { AdminGuard } from '#/auth/guards/admin.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import {
  InvitationSignUpController,
  InvitationsController,
} from '#/auth/invitations/invitations.controller'
import { InvitationSignUpService } from '#/auth/invitations/invitation-sign-up.service'
import { InvitationsService } from '#/auth/invitations/invitations.service'
import { OAuthService } from '#/auth/oauth/oauth.service'
import { REMOTE_MCP_CONFIG } from '#/config/remote-mcp'
import { SecurityEvents } from '#/auth/security-events'
import { UserKeysController } from '#/auth/keys/user-keys.controller'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import { PasskeysController } from '#/auth/passkeys/passkeys.controller'
import { PasskeysService } from '#/auth/passkeys/passkeys.service'
import { SecondFactorController } from '#/auth/second-factor/second-factor.controller'
import { SecondFactorService } from '#/auth/second-factor/second-factor.service'
import { OidcController } from '#/auth/oidc/oidc.controller'
import { DriveGrants } from '#/auth/oidc/drive-grants'
import { IdentityLinks } from '#/auth/oidc/identity-links'
import { PhotoOffers } from '#/auth/oidc/photo-offers'
import { OidcService } from '#/auth/oidc/oidc.service'
import {
  DRIVE_PICKER_CONFIG,
  drivePickerFromEnv,
  OIDC_FETCH,
  OIDC_PROVIDERS_CONFIG,
  oidcProvidersFromEnv,
} from '#/auth/oidc/providers'
import {
  SkillVersionController,
  SkillVersionService,
} from '#/auth/access-tokens/skill-version'
import { SessionsController } from '#/auth/sessions/sessions.controller'
import { SessionsService } from '#/auth/sessions/sessions.service'
import { env } from '#/config/env'

@Module({
  imports: [
    JwtModule.register({
      secret: env.JWT_SECRET,
    }),
  ],
  controllers: [
    AuthController,
    AccessTokensController,
    PasskeysController,
    SessionsController,
    SecondFactorController,
    InvitationsController,
    InvitationSignUpController,
    UserKeysController,
    OidcController,
    SkillVersionController,
  ],
  providers: [
    AuthService,
    JwtGuard,
    AccessTokensService,
    SkillVersionService,
    AccessTokenAuditHook,
    PasskeysService,
    UserKeysService,
    SessionsService,
    SecondFactorService,
    InvitationsService,
    InvitationSignUpService,
    AdminGuard,
    SecurityEvents,
    ProofOfWorkService,
    SignInFailures,
    // Remote MCP (#78): always provided so JwtGuard can refuse OAuth tokens
    // while it is off; its routes live in RemoteMcpModule.
    { provide: REMOTE_MCP_CONFIG, useValue: env.remoteMcp },
    OAuthService,
    // Sign in with Google (#896): off unless its client is set.
    { provide: OIDC_PROVIDERS_CONFIG, useValue: oidcProvidersFromEnv(env) },
    {
      provide: OIDC_FETCH,
      useValue: (...args: Parameters<typeof fetch>) => fetch(...args),
    },
    IdentityLinks,
    PhotoOffers,
    OidcService,
    // A file from Google Drive (#898): its access lives in memory only.
    DriveGrants,
    { provide: DRIVE_PICKER_CONFIG, useValue: drivePickerFromEnv(env) },
  ],
  // JwtGuard is instantiated in each consuming module: export what it injects.
  exports: [
    AuthService,
    JwtGuard,
    JwtModule,
    AccessTokensService,
    OAuthService,
    SecurityEvents,
    UserKeysService,
    DriveGrants,
    DRIVE_PICKER_CONFIG,
  ],
})
export class AuthModule {}
