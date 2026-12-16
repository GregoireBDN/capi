import type { ExecutionContext } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { ThrottlerOptions } from '@nestjs/throttler'
import type { FastifyRequest } from 'fastify'
import { readBearerToken } from '#/common/http/bearer'
import { readAccessCookie } from '#/auth/session-cookies'
import { env } from '#/config/env'
import { SESSION_USER_THROTTLER } from '#/throttle.config'

/**
 * Per-account rate limit for browser sessions (#824), on top of the
 * per-address one: one signed-in user sending from many addresses is held
 * back like one sending from a single address. Keyed by the user id of the
 * session's access JWT, verified here with the same secret as `JwtGuard`
 * (the throttler runs before it), so a forged or expired cookie never
 * reaches someone else's bucket: it is skipped here and refused by the guard.
 * Requests with `Authorization: Bearer` are left to the per-token bucket,
 * as `JwtGuard` then ignores the cookie.
 */
const jwt = new JwtService({ secret: env.JWT_SECRET })

/** The verified session user of a request, worked out once per request. */
const sessionUsers = new WeakMap<object, string | null>()

type ThrottledRequest = Pick<FastifyRequest, 'headers' | 'cookies'>

export function sessionUserOf(request: ThrottledRequest): string | null {
  const known = sessionUsers.get(request)
  if (known !== undefined) return known
  let user: string | null = null
  if (readBearerToken(request.headers?.authorization) === undefined) {
    const token = readAccessCookie(request as FastifyRequest)
    if (token) {
      try {
        const { sub } = jwt.verify<{ sub?: unknown }>(token)
        if (typeof sub === 'string' && sub) user = sub
      } catch {
        // Expired or forged: JwtGuard answers 401; nothing to count here.
      }
    }
  }
  sessionUsers.set(request, user)
  return user
}

export const sessionUserThrottler: ThrottlerOptions = {
  ...SESSION_USER_THROTTLER,
  skipIf: (context: ExecutionContext) =>
    !sessionUserOf(context.switchToHttp().getRequest<ThrottledRequest>()),
  getTracker: (request) =>
    `user:${sessionUserOf(request as ThrottledRequest) ?? ''}`,
}
