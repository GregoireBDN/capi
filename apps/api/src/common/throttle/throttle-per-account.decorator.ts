import { Throttle } from '@nestjs/throttler'
import {
  ACCESS_TOKEN_THROTTLER,
  SESSION_USER_THROTTLER,
  THROTTLE_TTL,
} from '#/throttle.config'

/**
 * A tighter per-account limit on a heavy route (#824): the same `limit` per
 * THROTTLE_TTL for the signed-in session's user and for an access token, on
 * top of the per-address limit (left as it is unless the route sets its own).
 */
export function ThrottlePerAccount(
  limit: number,
): MethodDecorator & ClassDecorator {
  const bucket = { ttl: THROTTLE_TTL, limit }
  return Throttle({
    [SESSION_USER_THROTTLER.name]: bucket,
    [ACCESS_TOKEN_THROTTLER.name]: bucket,
  })
}
