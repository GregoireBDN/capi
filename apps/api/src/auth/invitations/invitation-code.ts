import * as crypto from 'node:crypto'
import { and, isNull } from 'drizzle-orm'
import { env } from '#/config/env'
import { invitationsTable } from './invitations.schema'

/** 32 random bytes, URL-safe. */
export const newCode = () => crypto.randomBytes(32).toString('base64url')

export const hashCode = (code: string) =>
  crypto.createHash('sha256').update(code, 'utf8').digest('hex')

/**
 * The link carries the code in its fragment: a browser never sends it to a
 * server, so no proxy, Caddy or API log can hold it (#546), nor does a chat
 * app that fetches the page for its preview (#1693).
 */
export const signUpLink = (code: string) =>
  `${env.APP_URL}/inscription#code=${encodeURIComponent(code)}`

/** Neither used nor revoked. */
export const live = () =>
  and(isNull(invitationsTable.usedAt), isNull(invitationsTable.revokedAt))
