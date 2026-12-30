import { createHmac } from 'node:crypto'
import { JwtService } from '@nestjs/jwt'
import { EXAMPLE_PASS_TTL_SECONDS } from '#/auth/auth.constants'
import { env } from '#/config/env'

/**
 * The example pass (#1538, « Voir un exemple »): what a signed-in user's
 * browser or phone holds while they look at the example account, in the
 * `example` cookie (`session-cookies.ts`). It names nobody and opens one
 * thing: reads of the example account, the account of synthetic figures
 * (`role = 'example'`). `JwtGuard` answers every request that carries it
 * from that account and refuses whatever a read token could not do, so
 * nothing is written while looking, and no row of the example is ever the
 * user's.
 *
 * Signed with a key of its own, derived from `JWT_SECRET`: a pass is never
 * taken for a session's access token, nor the other way round.
 */
const passes = new JwtService({
  secret: createHmac('sha256', env.JWT_SECRET)
    .update('capi example pass v1')
    .digest('hex'),
})

export function signExamplePass(): string {
  return passes.sign({ example: true }, { expiresIn: EXAMPLE_PASS_TTL_SECONDS })
}

/** Whether `pass` is a pass this server signed, not expired. */
export function examplePassHolds(pass: string | undefined): boolean {
  if (!pass) return false
  try {
    return passes.verify<{ example?: unknown }>(pass).example === true
  } catch {
    return false
  }
}
