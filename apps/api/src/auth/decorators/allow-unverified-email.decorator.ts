import { SetMetadata } from '@nestjs/common'

export const ALLOW_UNVERIFIED_EMAIL_KEY = 'allowUnverifiedEmail'

/**
 * A `JwtGuard` route an account whose email is not verified yet may call
 * (#567): who it is, resending the link, signing out, deleting the account.
 * Every other guarded route answers 403 « Email not verified » until then.
 */
export const AllowUnverifiedEmail = () =>
  SetMetadata(ALLOW_UNVERIFIED_EMAIL_KEY, true)
