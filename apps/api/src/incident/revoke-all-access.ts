import type postgres from 'postgres'

/** How many of each were ended. */
export interface RevokedCounts {
  sessions: number
  accessTokens: number
  remoteConnections: number
  oauthTokens: number
  resetLinks: number
}

/**
 * The incident runbook's first step (#570, docs/runbooks/incident.md):
 * ends every session, access token and remote MCP connection of every user,
 * and spends every password reset link still open. Run as the database's
 * owner role (`migrate`), outside row-level security; one transaction, so
 * it ends all or nothing. Passwords, passkeys and second steps stay: users
 * sign in again. Access JWTs live 15 minutes more unless `JWT_SECRET` is
 * changed too (the runbook does both).
 */
export async function revokeAllAccess(
  sql: postgres.Sql | postgres.TransactionSql,
): Promise<RevokedCounts> {
  const run = async (tx: postgres.TransactionSql): Promise<RevokedCounts> => {
    const sessions = await tx`
      update refresh_tokens set revoked_at = now(), revoked_reason = 'incident'
      where revoked_at is null`
    const accessTokens = await tx`
      update personal_access_tokens set revoked_at = now()
      where revoked_at is null`
    const remoteConnections = await tx`
      update oauth_grants set revoked_at = now() where revoked_at is null`
    const oauthTokens = await tx`
      update oauth_tokens set revoked_at = now() where revoked_at is null`
    const resetLinks = await tx`
      update password_reset_tokens set used_at = now() where used_at is null`
    return {
      sessions: sessions.count,
      accessTokens: accessTokens.count,
      remoteConnections: remoteConnections.count,
      oauthTokens: oauthTokens.count,
      resetLinks: resetLinks.count,
    }
  }
  return 'savepoint' in sql
    ? sql.savepoint((tx) => run(tx))
    : (sql as postgres.Sql).begin((tx) => run(tx))
}
