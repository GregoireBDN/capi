import type { ThrottlerOptions } from '@nestjs/throttler'
import { accessTokenThrottler } from '#/auth/access-tokens/access-token.throttler'
import { sessionUserThrottler } from '#/auth/session-user.throttler'
import { addressBucket } from '#/common/http/address-bucket'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'

/**
 * The buckets every request is counted in (`ThrottlerModule` in
 * app.module.ts). Each is per route; a request is refused when any is full.
 */
export const APP_THROTTLERS: ThrottlerOptions[] = [
  // Per address: 60 requests / minute by default, an IPv6 address counted by
  // its /64 (#824). Sensitive auth routes tighten it with @Throttle().
  {
    name: 'default',
    ttl: THROTTLE_TTL,
    limit: THROTTLE_LIMITS.global,
    getTracker: (request) => addressBucket((request as { ip?: string }).ip),
  },
  // Per personal access token or remote MCP token, whoever relays it.
  accessTokenThrottler,
  // Per signed-in session's user, whatever address it sends from (#824).
  // Heavy routes tighten the last two with @ThrottlePerAccount().
  sessionUserThrottler,
]
