import '#/load-env'
import postgres from 'postgres'
import { env } from '#/config/env'
import { revokeAllAccess } from './revoke-all-access'

/**
 * `node dist/incident/revoke-all.js` (#570), in the `migrate` container
 * (owner role): ends every session, access token and remote MCP connection.
 * Prints counts only. docs/runbooks/incident.md.
 */
async function main() {
  const client = postgres(env.MIGRATION_DATABASE_URL ?? env.DATABASE_URL, {
    max: 1,
    onnotice: () => {},
  })
  try {
    const counts = await revokeAllAccess(client)
    console.log(
      `Ended: ${counts.sessions} session token(s), ${counts.accessTokens} access token(s), ${counts.remoteConnections} remote connection(s), ${counts.oauthTokens} OAuth token(s), ${counts.resetLinks} reset link(s) (#570).`,
    )
  } finally {
    await client.end()
  }
}

main().catch((err: unknown) => {
  console.error('Revoking failed:', (err as Error).message)
  process.exit(1)
})
