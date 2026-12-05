import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { revokeAllAccess } from './revoke-all-access'

const ROLLBACK = Symbol('rollback')

/**
 * The incident runbook's « revoke everything » (#570), on the test
 * database as the owner role, in a rolled-back transaction.
 */
describe.skipIf(!process.env.DATABASE_URL)('revokeAllAccess (#570)', () => {
  let client: postgres.Sql

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} })
  })
  afterAll(async () => {
    await client.end()
  })

  it('ends every open session and access token, and only those', async () => {
    await client
      .begin(async (tx) => {
        const [user] = await tx<{ id: string }[]>`
          insert into users (email, name, terms_accepted_at, terms_version)
          values ('incident@capi.test', 'Spec', now(), current_date)
          returning id`
        await tx`
          insert into refresh_tokens (user_id, family_id, token_hash, expires_at)
          values
            (${user.id}, gen_random_uuid(), 'spec-open', now() + interval '1 day'),
            (${user.id}, gen_random_uuid(), 'spec-old', now() + interval '1 day')`
        await tx`
          update refresh_tokens set revoked_at = now() - interval '1 day',
            revoked_reason = 'logout'
          where token_hash = 'spec-old'`
        await tx`
          insert into personal_access_tokens (user_id, name, token_hash, token_prefix, scope)
          values (${user.id}, 'Spec', 'spec-token-hash', 'cap_spec', 'read')`

        const counts = await revokeAllAccess(tx)
        expect(counts.sessions).toBeGreaterThanOrEqual(1)
        expect(counts.accessTokens).toBeGreaterThanOrEqual(1)

        const sessions = await tx<
          { token_hash: string; revoked_reason: string }[]
        >`
          select token_hash, revoked_reason from refresh_tokens
          where user_id = ${user.id} order by token_hash`
        expect(sessions).toEqual([
          { token_hash: 'spec-old', revoked_reason: 'logout' },
          { token_hash: 'spec-open', revoked_reason: 'incident' },
        ])
        const [open] = await tx<{ n: number }[]>`
          select count(*)::int as n from personal_access_tokens
          where user_id = ${user.id} and revoked_at is null`
        expect(open.n).toBe(0)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  })
})
