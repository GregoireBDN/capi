import { sql } from 'drizzle-orm'
import { demoSignInAllowed } from '#/auth/demo-sign-in'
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

/** The demo accounts' domain: their password is public (#219). */
const DEMO_DOMAIN = '@finances.test'

/**
 * Whether a password sign-in of this account asks for a second step
 * (#566). Always, except: on a server started with
 * `SECOND_FACTOR_REQUIRED=false` (refused in production: local runs and the
 * specs), and the demo accounts on a database the demo seed may write
 * (staging and the previews, the demo sign-in's own rule, #608).
 */
export function secondStepRequired(
  email: string,
  config: {
    required: boolean
    databaseUrl: string
    stagingDatabase: string | undefined
  },
): boolean {
  if (!config.required) return false
  if (
    email.toLowerCase().endsWith(DEMO_DOMAIN) &&
    demoSignInAllowed({
      enabled: true,
      databaseUrl: config.databaseUrl,
      stagingDatabase: config.stagingDatabase,
    })
  )
    return false
  return true
}
