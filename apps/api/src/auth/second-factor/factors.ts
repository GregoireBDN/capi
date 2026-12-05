import { sql } from 'drizzle-orm'
import { DEMO_EMAIL } from '#/database/demo/demo-data'
import { assertDemoTarget } from '#/database/demo/guard'
import { webauthnCredentialsTable } from '#/auth/passkeys/passkeys.schema'
import type { DatabaseService } from '#/database/database.service'
import { totpFactorsTable } from './second-factor.schema'

type Reader = Pick<DatabaseService['db'], 'select'>

/** The second factors of a user (#566): passkeys and a confirmed app. */
export async function secondFactorsOf(
  executor: Reader,
  userId: string,
): Promise<{ passkeys: number; totp: boolean }> {
  const [row] = await executor
    .select({
      passkeys: sql<number>`(select count(*)::int from ${webauthnCredentialsTable} where ${webauthnCredentialsTable.userId} = ${userId})`,
      totp: sql<boolean>`exists (select 1 from ${totpFactorsTable} where ${totpFactorsTable.userId} = ${userId} and ${totpFactorsTable.confirmedAt} is not null)`,
    })
    .from(sql`(select 1) as one`)
  return { passkeys: Number(row?.passkeys ?? 0), totp: Boolean(row?.totp) }
}

/**
 * Whether this server's database is one the demo seed may write (#219):
 * `finances_demo`, the specs', staging and the previews; never `finances`
 * nor, in production, anything but the staging database it names.
 */
export function onDemoDatabase(config: {
  databaseUrl: string
  nodeEnv: string | undefined
  stagingDatabase: string | undefined
}): boolean {
  try {
    assertDemoTarget(config.databaseUrl, config.nodeEnv, config.stagingDatabase)
    return true
  } catch {
    return false
  }
}

/** The demo accounts' domain: their passwords are public (#219). */
export const DEMO_DOMAIN = '@finances.test'

/**
 * Whether a password sign-in of this account asks for a second step
 * (#566). Always, except: on a server started with
 * `SECOND_FACTOR_REQUIRED=false` (refused in production: local runs and the
 * specs), and the demo account `usertest@finances.test` on a database the
 * demo seed may write (the previews' sign-in, the phone layout audit). The
 * other demo accounts keep the step, so it can be tried on a preview.
 */
export function secondStepRequired(
  email: string,
  config: {
    required: boolean
    databaseUrl: string
    nodeEnv: string | undefined
    stagingDatabase: string | undefined
  },
): boolean {
  if (!config.required) return false
  if (email.toLowerCase() === DEMO_EMAIL && onDemoDatabase(config)) return false
  return true
}
