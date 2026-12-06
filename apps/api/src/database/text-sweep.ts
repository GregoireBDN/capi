import { Logger } from '@nestjs/common'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import type { FastifyRequest } from 'fastify'
import { refreshTokensTable } from '#/auth/auth.schema'
import { userKeysTable } from '#/auth/keys/user-keys.schema'
import { readKeyCookie, readRefreshCookie } from '#/auth/session-cookies'
import { readBearerToken } from '#/auth/bearer'
import {
  openForToken,
  sessionKey,
  unwrap,
  UnwrapError,
} from '#/common/encryption/user-keys'
import {
  encryptUserText,
  readText,
  textKeyOf,
  type TextKeys,
  userTextEncryptionOn,
  userTextIndex,
  USER_TEXT_PREFIX,
} from '#/common/encryption/user-text'
import type { DatabaseService } from '#/database/database.service'
import {
  encryptedColumnName,
  USER_TEXT_COLUMNS,
  type UserTextColumn,
} from '#/database/schema/encrypted'

type Db = DatabaseService['db']

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex')

/**
 * What the request holds of its user's keys (#746): the session's copy of
 * the data key (its refresh token row, opened by the `data_key` cookie's
 * secret, #745), or the token's copy (#748, opened by the presented token,
 * which `JwtGuard` has already checked), and whether the user's text has
 * moved under it. One query.
 */
export async function loadTextKeys(
  db: Db,
  userId: string,
  request: FastifyRequest,
): Promise<TextKeys> {
  const token = request.accessToken
  const refreshToken = token ? undefined : readRefreshCookie(request)
  const secret = token ? undefined : readKeyCookie(request)
  const [row] = await db
    .select({
      encryptedAt: userKeysTable.textEncryptedAt,
      stored: refreshTokensTable.sessionKey,
    })
    .from(userKeysTable)
    .leftJoin(
      refreshTokensTable,
      and(
        eq(refreshTokensTable.userId, userKeysTable.userId),
        eq(refreshTokensTable.tokenHash, hashToken(refreshToken ?? '')),
        isNull(refreshTokensTable.revokedAt),
      ),
    )
    .where(eq(userKeysTable.userId, userId))
  const dataKey = token
    ? openForToken(
        token.wrappedKey,
        readBearerToken(request.headers?.authorization),
        userId,
      )
    : refreshToken && secret
      ? openSession(userId, row?.stored, secret)
      : null
  return {
    userId,
    textKey: dataKey ? textKeyOf(dataKey) : null,
    encrypted: !!row?.encryptedAt,
  }
}

function openSession(
  userId: string,
  stored: string | null | undefined,
  secret: string,
): Buffer | null {
  if (!stored) return null
  const dot = stored.indexOf('.')
  if (dot < 0) return null
  try {
    return unwrap(
      sessionKey(Buffer.from(secret, 'base64url'), stored.slice(0, dot)),
      stored.slice(dot + 1),
      userId,
      'session',
    )
  } catch (error) {
    if (!(error instanceof UnwrapError)) throw error
    return null
  }
}

/** Whether this request should move its user's text now. */
export function textSweepDue(keys: TextKeys): boolean {
  return !!keys.textKey && !keys.encrypted && userTextEncryptionOn()
}

const BATCH = 500
const logger = new Logger('TextSweep')

/**
 * Moves every label, note and name of the request's user under their key
 * (#746): clear text and `enc:v1:` values (the server's key, #569) become
 * `ut:v1:`, then `user_keys.text_encrypted_at` is set and the database
 * refuses clear text for them. Runs in the first request that holds the
 * key, as the user (row-level security keeps it to their rows), in its own
 * savepoint: a failure leaves things as they were and the next request
 * tries again. One request at a time per user (an advisory lock); a row
 * changed meanwhile is left to the next run. Logs counts only.
 */
export async function sweepUserText(db: Db, keys: TextKeys): Promise<boolean> {
  if (!keys.textKey) return false
  try {
    const done = await db.transaction(async (tx) => {
      const [lock] = await tx.execute<{ locked: boolean }>(
        sql`select pg_try_advisory_xact_lock(hashtext(${`capi user text ${keys.userId}`})) as locked`,
      )
      if (!lock?.locked) return false
      let moved = 0
      for (const entry of USER_TEXT_COLUMNS) {
        moved += await sweepColumn(tx, keys, entry)
      }
      if (!(await allMoved(tx))) return false
      await tx
        .update(userKeysTable)
        .set({ textEncryptedAt: new Date() })
        .where(eq(userKeysTable.userId, keys.userId))
      logger.log(`User text moved under the user's key: ${moved} values`)
      return true
    })
    if (done) keys.encrypted = true
    return done
  } catch (error) {
    logger.warn(
      `User text sweep failed: ${error instanceof Error ? error.name : 'error'}`,
    )
    return false
  }
}

async function sweepColumn(
  tx: Db,
  keys: TextKeys,
  entry: UserTextColumn,
): Promise<number> {
  const column = sql.identifier(entry.column)
  const table = sql.identifier(entry.table)
  const aad = encryptedColumnName(entry.table, entry.column)
  const rows = await tx.execute<{ id: string; value: string }>(sql`
    select id, ${column} as value from ${table}
     where user_id = app_user_id() and ${column} is not null
       and left(${column}, ${USER_TEXT_PREFIX.length}) <> ${USER_TEXT_PREFIX}`)
  const options = { serverKey: entry.serverKey }
  const updates = rows.map((row) => {
    const clear = readText(aad, row.value, options, keys)
    if (entry.json) JSON.parse(clear)
    return {
      id: row.id,
      old: row.value,
      value: encryptUserText(keys.textKey!, keys.userId, aad, clear),
      index: entry.userIndex
        ? userTextIndex(keys.textKey!, aad, clear.toLowerCase())
        : null,
    }
  })
  for (let at = 0; at < updates.length; at += BATCH) {
    const batch = updates.slice(at, at + BATCH)
    const values = sql.join(
      batch.map(
        (u) =>
          sql`(${u.id}::uuid, ${u.old}::text, ${u.value}::text, ${u.index}::text)`,
      ),
      sql`, `,
    )
    const setIndex = entry.userIndex
      ? sql`, ${sql.identifier(entry.userIndex)} = v.index`
      : sql``
    await tx.execute(sql`
      update ${table} set ${column} = v.value${setIndex}
        from (values ${values}) as v(id, old, value, index)
       where ${table}.id = v.id and ${table}.${column} = v.old`)
  }
  return updates.length
}

/** No value of the user's is left outside their key. */
async function allMoved(tx: Db): Promise<boolean> {
  for (const entry of USER_TEXT_COLUMNS) {
    const column = sql.identifier(entry.column)
    const [left] = await tx.execute<{ found: number }>(sql`
      select 1 as found from ${sql.identifier(entry.table)}
       where user_id = app_user_id() and ${column} is not null
         and left(${column}, ${USER_TEXT_PREFIX.length}) <> ${USER_TEXT_PREFIX}
       limit 1`)
    if (left) return false
  }
  return true
}
