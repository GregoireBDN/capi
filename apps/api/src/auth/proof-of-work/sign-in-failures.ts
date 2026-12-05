import { createHmac } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { env } from '#/config/env'

/**
 * After a failed password sign-in, the next attempts from that address or for
 * that email need a proof of work (#567) for this long. A person who mistyped
 * does not notice (the browser solves one in the background); a bot trying
 * passwords pays for every attempt. The per-account lockout is #565.
 */
export const SIGN_IN_FAILURE_WINDOW_MS = 15 * 60 * 1000
/** At most this many keys remembered: the oldest go first. */
const LIMIT = 100_000

@Injectable()
export class SignInFailures {
  private readonly until = new Map<string, number>()
  private readonly key = createHmac('sha256', env.JWT_SECRET)
    .update('capi:sign-in-failures')
    .digest()

  record(ip: string | undefined, email: string, now = Date.now()): void {
    for (const key of this.keys(ip, email)) {
      this.until.delete(key)
      this.until.set(key, now + SIGN_IN_FAILURE_WINDOW_MS)
    }
    while (this.until.size > LIMIT) {
      const oldest = this.until.keys().next().value
      if (oldest === undefined) break
      this.until.delete(oldest)
    }
  }

  /** Whether a recent failure asks this attempt for a proof of work. */
  proofRequired(ip: string | undefined, email: string, now = Date.now()) {
    return this.keys(ip, email).some((key) => (this.until.get(key) ?? 0) > now)
  }

  /**
   * Never the email in memory: a keyed hash, like the IP. Lower-cased, so a
   * change of case is the same account.
   */
  private keys(ip: string | undefined, email: string): string[] {
    const hash = (text: string) =>
      createHmac('sha256', this.key).update(text).digest('base64url')
    const keys = [`e:${hash(email.trim().toLowerCase())}`]
    if (ip) keys.push(`i:${hash(ip)}`)
    return keys
  }
}
