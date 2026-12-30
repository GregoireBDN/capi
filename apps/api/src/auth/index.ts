// Public surface of the auth domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { recordAdminAction } from './admin-audit'
export { accessTokenThrottler } from './access-tokens/access-token.throttler'
export { TokenAccess } from './access-tokens/token-access.decorator'
export {
  INVITATION_REMOVED_AFTER_DAYS,
  SESSION_MAX_LIFETIME_MS,
} from './auth.constants'
export { AuthModule } from './auth.module'
export { AllowUnverifiedEmail } from './decorators/allow-unverified-email.decorator'
export { CurrentUser } from './decorators/current-user.decorator'
export { UserDto } from './dto/user.dto'
export { AdminGuard } from './guards/admin.guard'
export { FreshAuthGuard } from './guards/fresh-auth.guard'
export { JwtGuard } from './guards/jwt.guard'
export { UserKeysService } from './keys/user-keys.service'
export { RemoteMcpModule } from './oauth/remote-mcp.module'
export { DriveGrants } from './oidc/drive-grants'
export { DRIVE_PICKER_CONFIG, type DrivePickerConfig } from './oidc/providers'
export type { RequestAccessToken, RequestUser } from './request-user'
export {
  type SecurityEvent,
  SecurityEvents,
  type SignInFailure,
} from './security-events'
export { signExamplePass } from './example-pass'
export {
  readKeyCookie,
  readRefreshCookie,
  setExampleCookie,
} from './session-cookies'
export { sessionUserThrottler } from './session-user.throttler'
