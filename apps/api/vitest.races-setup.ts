import postgres from 'postgres'
import { beforeAll } from 'vitest'

/**
 * Before each `*.race.spec.ts` file: a race spec commits users and deletes
 * them at its end, which leaves the instance claimed and empty, so the next
 * file's first user would be refused (`users_sign_up_stays_closed`, #547).
 */
beforeAll(async () => {
  const url = process.env.DATABASE_URL
  if (!url) return
  const client = postgres(url, { max: 1, onnotice: () => {} })
  try {
    await client`delete from instance_claim where not exists (select 1 from users)`
  } finally {
    await client.end()
  }
})
