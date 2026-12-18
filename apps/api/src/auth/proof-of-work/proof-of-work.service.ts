import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto'
import { ForbiddenException, Injectable } from '@nestjs/common'
import { AUTH_ERRORS } from '#/auth/auth.constants'
import { env } from '#/config/env'
import { SECOND_MS } from '#/common/durations'

/**
 * A self-hosted proof of work on the public auth forms (#567, ADR 0010): no
 * third-party CAPTCHA, nothing leaves the server. The browser receives a
 * signed challenge and searches the number whose SHA-256 with the salt gives
 * it (on average `max / 2` hashes, about half a second on a phone, done in a
 * worker while the form is filled), then sends it back with the form. Cheap
 * for one person, costly for a bot sending thousands of requests.
 *
 * The challenge is stateless (an HMAC signs it, with its expiry in the salt);
 * a solved challenge is kept until it expires so it serves once only. Kept in
 * memory: the API runs as one process, and a restart lets at most an
 * unexpired proof be replayed once more.
 */
export const PROOF_OF_WORK_TTL_MS = 10 * 60 * 1000
/**
 * Upper bound of the secret number: the cost of a proof. Specs only (like
 * `PASSWORD_KDF`): the same code path at a light cost, since every spec
 * sign-in solves one synchronously and the full cost made the auth specs
 * time out on a shared CI runner. Never in a running app.
 */
const PROOF_OF_WORK_MAX_NUMBER = process.env['VITEST'] ? 2_000 : 150_000
/** At most this many spent challenges remembered (they expire anyway). */
const SPENT_LIMIT = 50_000

export interface ProofOfWorkChallenge {
  algorithm: 'SHA-256'
  challenge: string
  maxnumber: number
  salt: string
  signature: string
}

interface ProofOfWorkSolution {
  challenge: string
  number: number
  salt: string
  signature: string
}

const sha256Hex = (text: string) =>
  createHash('sha256').update(text).digest('hex')

@Injectable()
export class ProofOfWorkService {
  /** Solved challenges, with their expiry, refused when presented again. */
  private readonly spent = new Map<string, number>()
  private readonly key = createHmac('sha256', env.JWT_SECRET)
    .update('capi:proof-of-work')
    .digest()

  issue(now = Date.now()): ProofOfWorkChallenge {
    const expires = Math.floor((now + PROOF_OF_WORK_TTL_MS) / SECOND_MS)
    const salt = `${randomBytes(12).toString('hex')}?expires=${expires}`
    const challenge = sha256Hex(
      `${salt}${randomInt(0, PROOF_OF_WORK_MAX_NUMBER + 1)}`,
    )
    return {
      algorithm: 'SHA-256',
      challenge,
      maxnumber: PROOF_OF_WORK_MAX_NUMBER,
      salt,
      signature: this.sign(challenge),
    }
  }

  /** Whether `proof` (base64 JSON from the browser) is valid, and spends it. */
  verify(proof: string | undefined, now = Date.now()): boolean {
    const solution = parse(proof)
    if (!solution) return false
    const { challenge, number, salt, signature } = solution
    const expires = Number(/[?&]expires=(\d+)$/.exec(salt)?.[1])
    if (!Number.isFinite(expires) || expires * SECOND_MS <= now) return false
    if (!this.signed(challenge, signature)) return false
    if (sha256Hex(`${salt}${number}`) !== challenge) return false
    this.prune(now)
    if (this.spent.has(challenge)) return false
    this.spent.set(challenge, expires * SECOND_MS)
    return true
  }

  /** 403 « Proof of work required » unless `proof` is valid. */
  require(proof: string | undefined, now = Date.now()): void {
    if (!this.verify(proof, now))
      throw new ForbiddenException(AUTH_ERRORS.PROOF_OF_WORK_REQUIRED)
  }

  private sign(challenge: string): string {
    return createHmac('sha256', this.key).update(challenge).digest('hex')
  }

  private signed(challenge: string, signature: string): boolean {
    const expected = Buffer.from(this.sign(challenge), 'hex')
    const given = Buffer.from(signature, 'hex')
    return given.length === expected.length && timingSafeEqual(given, expected)
  }

  private prune(now: number): void {
    for (const [challenge, expiresAt] of this.spent) {
      if (expiresAt <= now) this.spent.delete(challenge)
    }
    // A flood of valid proofs is bounded by the cost of each; still, never
    // let the map grow without limit: the oldest go first.
    while (this.spent.size >= SPENT_LIMIT) {
      const oldest = this.spent.keys().next().value
      if (oldest === undefined) break
      this.spent.delete(oldest)
    }
  }
}

function parse(proof: string | undefined): ProofOfWorkSolution | null {
  if (!proof || proof.length > 2048) return null
  try {
    const value: unknown = JSON.parse(
      Buffer.from(proof, 'base64').toString('utf8'),
    )
    if (!value || typeof value !== 'object') return null
    const { challenge, number, salt, signature } = value as Record<
      string,
      unknown
    >
    if (
      typeof challenge !== 'string' ||
      typeof salt !== 'string' ||
      typeof signature !== 'string' ||
      typeof number !== 'number' ||
      !Number.isSafeInteger(number) ||
      number < 0
    )
      return null
    return { challenge, number, salt, signature }
  } catch {
    return null
  }
}

/**
 * Solves a challenge the way the browser does (specs, scripts): the number
 * whose hash with the salt is the challenge.
 */
export function solveProofOfWork(challenge: ProofOfWorkChallenge): string {
  for (let number = 0; number <= challenge.maxnumber; number++) {
    if (sha256Hex(`${challenge.salt}${number}`) === challenge.challenge) {
      return Buffer.from(
        JSON.stringify({
          algorithm: challenge.algorithm,
          challenge: challenge.challenge,
          number,
          salt: challenge.salt,
          signature: challenge.signature,
        }),
      ).toString('base64')
    }
  }
  throw new Error('Proof of work: no solution')
}
