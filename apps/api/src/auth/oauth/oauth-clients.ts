import {
  and,
  asc,
  count,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  notExists,
} from 'drizzle-orm'
import type { z } from 'zod'
import {
  MAX_OAUTH_CLIENTS,
  OAUTH_PENDING_CLIENT_GRACE_MS,
} from './oauth.constants'
import {
  oauthAuditTable,
  oauthClientsTable,
  oauthGrantsTable,
} from './oauth.schema'
import { type Db, OAuthError, registrationSchema } from './oauth-shared'
import { assistantOfCallbacks, redirectUriAllowed } from '#/config/remote-mcp'
import { SECOND_MS } from '#/common/durations'

/**
 * Dynamic Client Registration (RFC 7591): what a client may ask, and room
 * for it among the registered clients (#836) (#973: split out of
 * `oauth.service.ts`).
 */

type Registration = z.infer<typeof registrationSchema>

/**
 * The registration asked, checked (RFC 7591 §3.2.2 errors otherwise). A
 * client whose callbacks all belong to one assistant is named after it
 * (#1055), whatever name it asked.
 */
export function checkRegistration(
  body: unknown,
  allowedRedirectUris: readonly string[],
): Registration {
  const parsed = registrationSchema.safeParse(body)
  if (!parsed.success) {
    throw new OAuthError(
      'invalid_client_metadata',
      'redirect_uris is required (1 to 10 URIs)',
    )
  }
  const input = parsed.data
  if (
    !input.redirect_uris.every((uri) =>
      redirectUriAllowed(uri, allowedRedirectUris),
    )
  ) {
    throw new OAuthError(
      'invalid_redirect_uri',
      'This server only accepts its allow-listed redirect URIs',
    )
  }
  if (
    input.token_endpoint_auth_method !== undefined &&
    input.token_endpoint_auth_method !== 'none'
  ) {
    throw new OAuthError(
      'invalid_client_metadata',
      'Only public clients are supported (token_endpoint_auth_method "none")',
    )
  }
  const grantTypes = input.grant_types ?? ['authorization_code']
  if (
    !grantTypes.every((type) =>
      ['authorization_code', 'refresh_token'].includes(type),
    )
  ) {
    throw new OAuthError(
      'invalid_client_metadata',
      'Supported grant types: authorization_code, refresh_token',
    )
  }
  if (
    input.response_types &&
    !input.response_types.every((t) => t === 'code')
  ) {
    throw new OAuthError(
      'invalid_client_metadata',
      'Supported response type: code',
    )
  }
  return {
    ...input,
    client_name: assistantOfCallbacks(input.redirect_uris) ?? input.client_name,
  }
}

/**
 * Keeps at most `MAX_OAUTH_CLIENTS` - 1 clients before an insert (#836) by
 * deleting the oldest ones that can go:
 * - older than `OAUTH_PENDING_CLIENT_GRACE_MS`, so a consent may no longer
 *   be under way;
 * - without a live grant (one neither revoked nor expired);
 * - without an audit row still kept, so a user's « Connexions » journal
 *   never loses a line before its 90 days.
 * With too few to evict, registration is refused with a 429, never by
 * evicting a younger one.
 */
export async function makeRoomForClient(db: Db, now: Date): Promise<void> {
  const [{ total }] = await db
    .select({ total: count() })
    .from(oauthClientsTable)
  if (total < MAX_OAUTH_CLIENTS) return
  const needed = total - MAX_OAUTH_CLIENTS + 1
  const unused = await db
    .select({ id: oauthClientsTable.id })
    .from(oauthClientsTable)
    .where(
      and(
        lt(
          oauthClientsTable.createdAt,
          new Date(now.getTime() - OAUTH_PENDING_CLIENT_GRACE_MS),
        ),
        notExists(
          db
            .select({ id: oauthGrantsTable.id })
            .from(oauthGrantsTable)
            .where(
              and(
                eq(oauthGrantsTable.clientId, oauthClientsTable.id),
                isNull(oauthGrantsTable.revokedAt),
                gt(oauthGrantsTable.expiresAt, now),
              ),
            ),
        ),
        notExists(
          db
            .select({ id: oauthAuditTable.id })
            .from(oauthAuditTable)
            .innerJoin(
              oauthGrantsTable,
              eq(oauthGrantsTable.id, oauthAuditTable.grantId),
            )
            .where(eq(oauthGrantsTable.clientId, oauthClientsTable.id)),
        ),
      ),
    )
    .orderBy(asc(oauthClientsTable.createdAt))
    .limit(needed)
  if (unused.length < needed) {
    throw new OAuthError(
      'temporarily_unavailable',
      'Too many registered clients, try again later',
      429,
      Math.ceil(OAUTH_PENDING_CLIENT_GRACE_MS / SECOND_MS),
    )
  }
  await db.delete(oauthClientsTable).where(
    inArray(
      oauthClientsTable.id,
      unused.map((row) => row.id),
    ),
  )
}
