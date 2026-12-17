import { Logger } from '@nestjs/common'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import type { FastifyRequest } from 'fastify'
import { refreshTokensTable } from '#/auth/auth.schema'
import { userKeysTable } from '#/auth/keys/user-keys.schema'
import { readKeyCookie, readRefreshCookie } from '#/auth/session-cookies'
import { readBearerToken } from '#/common/http/bearer'
import {
  openForToken,
  sessionKey,
  unwrap,
  UnwrapError,
} from '#/common/encryption/user-keys'
import {
  dedupeKeyOf,
  encryptUserText,
  readText,
  textKeyOf,
  type TextKeys,
  userTextEncryptionOn,
  userTextIndex,
  USER_TEXT_PREFIX,
} from '#/common/encryption/user-text'
import { SEALED_TEXT_PREFIX } from '#/common/encryption/sealed-text'
import type { DatabaseService } from '#/database/database.service'
import {
  encryptedColumnName,
  USER_TEXT_COLUMNS,
  type UserTextColumn,
} from '#/database/schema/encrypted'
import { KEYED_HASH_PREFIX, rekeyDedupeHashes } from '#/imports'
import { expectedNameCopies } from '#/database/name-copies'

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
      sealedAt: userKeysTable.sealedTextAt,
      publicKey: userKeysTable.publicKey,
      wrappedPrivateKey: userKeysTable.wrappedPrivateKey,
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
    publicKey: row?.publicKey ?? null,
    privateKey:
      dataKey && row
        ? openPrivateKey(userId, row.wrappedPrivateKey, dataKey)
        : null,
    sealedAt: row?.sealedAt ?? null,
  }
}

function openPrivateKey(
  userId: string,
  wrapped: string,
  dataKey: Buffer,
): Buffer | null {
  try {
    return unwrap(dataKey, wrapped, userId, 'private-key')
  } catch (error) {
    if (!(error instanceof UnwrapError)) throw error
    return null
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

/** Whether this request should make what jobs sealed `ut:v1:` now (#749). */
export function resealDue(keys: TextKeys): boolean {
  return !!keys.textKey && keys.encrypted && !!keys.sealedAt
}

const BATCH = 500
const logger = new Logger('TextSweep')

/**
 * Moves every label, note and name of the request's user under their key
 * (#746): clear text and `enc:v1:` values (the server's key, #569) become
 * `ut:v1:`, and the import dedupe hashes of their bank rows are made again
 * under the key (#747, `rekeyDedupeHashes`); then
 * `user_keys.text_encrypted_at` is set and the database refuses clear text
 * and unkeyed hashes for them. Runs in the first request that holds the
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
      await copyExpectedNames(tx, keys)
      const rekeyed = await rekeyDedupe(tx, keys)
      if (!(await allMoved(tx))) return false
      await tx
        .update(userKeysTable)
        .set({ textEncryptedAt: new Date() })
        .where(eq(userKeysTable.userId, keys.userId))
      logger.log(
        `User text moved under the user's key: ${moved} values, ${rekeyed} hashes`,
      )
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
  sealedOnly = false,
): Promise<number> {
  const column = textOf(entry)
  const table = sql.identifier(entry.table)
  const aad = encryptedColumnName(entry.table, entry.column)
  // Every value not under the key yet, or only what jobs sealed (#749).
  const which = sealedOnly
    ? sql`left(${column}, ${SEALED_TEXT_PREFIX.length}) = ${SEALED_TEXT_PREFIX}`
    : sql`left(${column}, ${USER_TEXT_PREFIX.length}) <> ${USER_TEXT_PREFIX}`
  const rows = await tx.execute<{ id: string; value: string }>(sql`
    select id, ${column} as value from ${table}
     where user_id = app_user_id() and ${column} is not null and ${which}`)
  const options = { serverKey: entry.serverKey }
  const updates = rows.map((row) => {
    const clear = readText(aad, row.value, options, keys)
    if (entry.json || entry.jsonb) JSON.parse(clear)
    return {
      id: row.id,
      old: row.value,
      value: encryptUserText(keys.textKey!, keys.userId, aad, clear),
      index: entry.userIndex
        ? userTextIndex(
            keys.textKey!,
            aad,
            entry.indexExact ? clear : clear.toLowerCase(),
          )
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
    const target = sql.identifier(entry.column)
    const value = entry.jsonb ? sql`to_jsonb(v.value)` : sql`v.value`
    await tx.execute(sql`
      update ${table} set ${target} = ${value}${setIndex}
        from (values ${values}) as v(id, old, value, index)
       where ${table}.id = v.id and ${column} = v.old`)
  }
  return updates.length
}

/**
 * Makes every text a job sealed for the request's user (`us:v1:`, #749)
 * `ut:v1:` under their key, then clears `user_keys.sealed_text_at` unless a
 * job sealed again meanwhile. Same savepoint, lock and failure rules as
 * {@link sweepUserText}; a value that no longer opens (keys made anew) is
 * kept as « Illisible ». Logs counts only.
 */
export async function resealUserText(db: Db, keys: TextKeys): Promise<boolean> {
  if (!keys.textKey || !keys.sealedAt) return false
  const sealedAt = keys.sealedAt
  try {
    const done = await db.transaction(async (tx) => {
      const [lock] = await tx.execute<{ locked: boolean }>(
        sql`select pg_try_advisory_xact_lock(hashtext(${`capi user text ${keys.userId}`})) as locked`,
      )
      if (!lock?.locked) return false
      let moved = 0
      for (const entry of USER_TEXT_COLUMNS) {
        moved += await sweepColumn(tx, keys, entry, true)
      }
      await tx
        .update(userKeysTable)
        .set({ sealedTextAt: null })
        .where(
          and(
            eq(userKeysTable.userId, keys.userId),
            eq(userKeysTable.sealedTextAt, sealedAt),
          ),
        )
      logger.log(`Sealed text moved under the user's key: ${moved} values`)
      return true
    })
    if (done) keys.sealedAt = null
    return done
  } catch (error) {
    logger.warn(
      `Sealed text sweep failed: ${error instanceof Error ? error.name : 'error'}`,
    )
    return false
  }
}

/**
 * Gives every subscription (and every charge a contact pays monthly, #1027)
 * whose name is under the key its copies for the charges a job writes
 * (#839, `expectedNameCopies`): the job cannot read the name.
 */
async function copyExpectedNames(tx: Db, keys: TextKeys): Promise<void> {
  for (const table of ['recurring_items', 'contact_charges'] as const) {
    const rows = await tx.execute<{ id: string; name: string }>(sql`
      select id, name from ${sql.identifier(table)}
       where user_id = app_user_id()
         and left(name, ${USER_TEXT_PREFIX.length}) = ${USER_TEXT_PREFIX}
         and (expected_raw_label is null or expected_merchant is null)`)
    const column = encryptedColumnName(table, 'name')
    for (const row of rows) {
      const copies = expectedNameCopies(
        readText(column, row.name, { serverKey: false }, keys),
        keys,
      )
      await tx.execute(sql`
        update ${sql.identifier(table)}
           set expected_raw_label = ${copies.expectedRawLabel},
               expected_merchant = ${copies.expectedMerchant}
         where id = ${row.id} and name = ${row.name}`)
    }
  }
}

/** Bank rows (not noted by hand) whose dedupe hash is not keyed yet. */
const unkeyedBankRows = sql`user_id = app_user_id() and not manual
   and left(dedupe_hash, ${KEYED_HASH_PREFIX.length}) <> ${KEYED_HASH_PREFIX}`

/**
 * Makes the user's unkeyed dedupe hashes again under their key (#747),
 * each keeping its occurrence. Reads the labels as moved just before.
 */
async function rekeyDedupe(tx: Db, keys: TextKeys): Promise<number> {
  const rows = await tx.execute<{
    id: string
    account_id: string
    booking_date: string
    amount_cents: string | number
    raw_label: string
    dedupe_hash: string
  }>(sql`
    select id, account_id, bank_booking_date::text as booking_date,
           bank_amount_cents as amount_cents, raw_label, dedupe_hash
      from transactions where ${unkeyedBankRows}`)
  if (rows.length === 0) return 0
  const column = encryptedColumnName('transactions', 'raw_label')
  const stored = rows.map((row) => ({
    id: row.id,
    accountId: row.account_id,
    bookingDate: row.booking_date,
    amountCents: Number(row.amount_cents),
    rawLabel: readText(column, row.raw_label, { serverKey: false }, keys),
    dedupeHash: row.dedupe_hash,
  }))
  const hashes = rekeyDedupeHashes(stored, dedupeKeyOf(keys.textKey!))
  const updates = stored.map((row) => ({
    id: row.id,
    old: row.dedupeHash,
    hash: hashes.get(row.id)!,
  }))
  for (let at = 0; at < updates.length; at += BATCH) {
    const values = sql.join(
      updates
        .slice(at, at + BATCH)
        .map((u) => sql`(${u.id}::uuid, ${u.old}::text, ${u.hash}::text)`),
      sql`, `,
    )
    await tx.execute(sql`
      update transactions set dedupe_hash = v.hash
        from (values ${values}) as v(id, old, hash)
       where transactions.id = v.id and transactions.dedupe_hash = v.old`)
  }
  return updates.length
}

/** No value of the user's is left outside their key, nor an unkeyed hash. */
async function allMoved(tx: Db): Promise<boolean> {
  const [unkeyed] = await tx.execute<{ found: number }>(sql`
    select 1 as found from transactions where ${unkeyedBankRows} limit 1`)
  if (unkeyed) return false
  for (const entry of USER_TEXT_COLUMNS) {
    const column = textOf(entry)
    const [left] = await tx.execute<{ found: number }>(sql`
      select 1 as found from ${sql.identifier(entry.table)}
       where user_id = app_user_id() and ${column} is not null
         and left(${column}, ${USER_TEXT_PREFIX.length}) <> ${USER_TEXT_PREFIX}
       limit 1`)
    if (left) return false
  }
  return true
}

/** A column's stored text: a `jsonb` one's string, or its JSON text (#839). */
function textOf(entry: UserTextColumn) {
  const column = sql.identifier(entry.column)
  return entry.jsonb ? sql`(${column} #>> '{}')` : column
}
