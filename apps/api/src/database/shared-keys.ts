import { Logger } from '@nestjs/common'
import { and, eq, sql } from 'drizzle-orm'
import { sharedObjectKeysTable } from '#/auth/keys/shared-object-keys.schema'
import { decryptField, isEncrypted } from '#/common/encryption/field-encryption'
import {
  encryptSharedText,
  newObjectKey,
  objectTextKey,
  openObjectKey,
  SHARED_TEXT_PREFIX,
  wrapObjectKey,
} from '#/common/encryption/shared-text'
import {
  type TextKeys,
  userTextEncryptionOn,
} from '#/common/encryption/user-text'
import type { DatabaseService } from '#/database/database.service'
import { encryptedColumnName } from '#/database/schema/encrypted'

type Db = DatabaseService['db']

const logger = new Logger('SharedKeys')

/** A member's copy of an object's key, as the request reads it. */
interface Copy {
  objectId: string
  kind: 'link' | 'budget'
  memberUserId: string
  publicKey: string
  wrappedKey: string
  sweptAt: Date | null
}

/**
 * The keys of the request user's shared objects (ADR 0011 B6, #750): every
 * copy row-level security lets them see (their objects only), the ones
 * sealed to them opened with their private key into `keys.sharedKeys`, and
 * the objects that have a key at all into `keys.keyedObjects` (a write
 * without the key answers 423). One query. Returns the copies.
 */
export async function loadSharedKeys(db: Db, keys: TextKeys): Promise<Copy[]> {
  const k = sharedObjectKeysTable
  const rows = await db
    .select({
      linkId: k.linkId,
      budgetId: k.budgetId,
      memberUserId: k.memberUserId,
      publicKey: k.publicKey,
      wrappedKey: k.wrappedKey,
      sweptAt: k.sweptAt,
    })
    .from(k)
  const copies = rows.map(
    (row): Copy => ({
      objectId: (row.linkId ?? row.budgetId)!,
      kind: row.linkId ? 'link' : 'budget',
      memberUserId: row.memberUserId,
      publicKey: row.publicKey,
      wrappedKey: row.wrappedKey,
      sweptAt: row.sweptAt,
    }),
  )
  keys.keyedObjects = new Set(copies.map((c) => c.objectId))
  keys.sharedKeys = new Map()
  for (const copy of copies) {
    if (copy.memberUserId !== keys.userId) continue
    const key = openCopy(keys, copy)
    if (key) keys.sharedKeys.set(copy.objectId, objectTextKey(key))
  }
  return copies
}

function openCopy(keys: TextKeys, copy: Copy): Buffer | null {
  if (!keys.privateKey || !keys.publicKey) return null
  if (copy.publicKey !== keys.publicKey) return null
  return openObjectKey(
    keys.privateKey,
    keys.publicKey,
    copy.objectId,
    copy.memberUserId,
    copy.wrappedKey,
  )
}

/** A shared object of the user's, with the other member and their key. */
interface SharedObject {
  kind: 'link' | 'budget'
  id: string
  other: string | null
  otherPublicKey: string | null
}

/**
 * Whether this request may make or hand on its user's shared keys: it opened
 * their private key, and their own text goes under their key (the switch,
 * or they moved already).
 */
export function sharedKeysDue(keys: TextKeys): boolean {
  return (
    !!keys.privateKey &&
    !!keys.publicKey &&
    (keys.encrypted || userTextEncryptionOn())
  )
}

/**
 * Gives each shared object of the request's user a key and each member a
 * copy (#750), then moves what the user wrote there under it:
 *
 * - an object without a key gets one once every member has a key pair,
 *   sealed to each of them;
 * - a member without a copy for their current public key (who joined later,
 *   or whose keys were made anew) gets one from a member who holds the key;
 * - when no copy opens any more for anyone (both reset without the recovery
 *   key), a new key is made: the old texts read « Illisible »;
 * - the user's own texts in the object (`swept_at` null on their copy) are
 *   re-encrypted under it.
 *
 * Runs as the user, each object in its own savepoint under an advisory lock;
 * a failure is logged (counts only) and tried again at the next request.
 */
export async function ensureSharedKeys(
  db: Db,
  keys: TextKeys,
  copies: Copy[],
): Promise<void> {
  if (!sharedKeysDue(keys)) return
  const objects = await db.execute<{
    kind: 'link' | 'budget'
    id: string
    other: string | null
    other_public_key: string | null
  }>(sql`
    select o.kind, o.id, o.other, k.public_key as other_public_key
      from (
        select 'link' as kind, l.id,
               case when l.from_user_id = app_user_id() then l.to_user_id
                    else l.from_user_id end as other
          from contact_links l
         where l.accepted_at is not null
           and (l.from_user_id = app_user_id() or l.to_user_id = app_user_id())
        union all
        select 'budget', b.id,
               case when b.first_user_id = app_user_id() then b.second_user_id
                    else b.first_user_id end
          from shared_budgets b
         where b.first_user_id = app_user_id() or b.second_user_id = app_user_id()
      ) o
      left join user_keys k on k.user_id = o.other`)
  for (const row of objects) {
    const object: SharedObject = {
      kind: row.kind,
      id: row.id,
      other: row.other,
      otherPublicKey: row.other_public_key,
    }
    const mine = copies.filter((c) => c.objectId === object.id)
    if (!workDue(keys, object, mine)) continue
    try {
      const textKey = await db.transaction(async (tx) => {
        const [lock] = await tx.execute<{ locked: boolean }>(
          sql`select pg_try_advisory_xact_lock(hashtext(${`capi shared key ${object.id}`})) as locked`,
        )
        if (!lock?.locked) return null
        return settleObject(tx, keys, object)
      })
      // Only once the copies are written: a failure leaves the keys as read.
      if (textKey) {
        keys.sharedKeys ??= new Map()
        keys.sharedKeys.set(object.id, textKey)
        keys.keyedObjects ??= new Set()
        keys.keyedObjects.add(object.id)
      }
    } catch (error) {
      logger.warn(
        `Shared key step failed: ${error instanceof Error ? error.name : 'error'}`,
      )
    }
  }
}

/** Whether the object needs a key, a copy or a sweep, from what was loaded. */
function workDue(keys: TextKeys, object: SharedObject, copies: Copy[]) {
  const own = copies.find((c) => c.memberUserId === keys.userId)
  const opened = keys.sharedKeys?.has(object.id)
  if (copies.length === 0) return !object.other || !!object.otherPublicKey
  if (!opened) return true
  if (!own?.sweptAt) return true
  if (!object.other || !object.otherPublicKey) return false
  const theirs = copies.find((c) => c.memberUserId === object.other)
  return theirs?.publicKey !== object.otherPublicKey
}

/**
 * Under the object's lock: what {@link ensureSharedKeys} says, read again.
 * Returns the object's text key when the user holds it.
 */
async function settleObject(
  tx: Db,
  keys: TextKeys,
  object: SharedObject,
): Promise<Buffer | null> {
  const k = sharedObjectKeysTable
  const objectColumn = object.kind === 'link' ? k.linkId : k.budgetId
  const rows = await tx.select().from(k).where(eq(objectColumn, object.id))
  const copies: Copy[] = rows.map((row) => ({
    objectId: object.id,
    kind: object.kind,
    memberUserId: row.memberUserId,
    publicKey: row.publicKey,
    wrappedKey: row.wrappedKey,
    sweptAt: row.sweptAt,
  }))
  const own = copies.find((c) => c.memberUserId === keys.userId)
  let key = own ? openCopy(keys, own) : null
  if (!key) {
    const otherCurrent =
      object.other &&
      copies.some(
        (c) =>
          c.memberUserId === object.other &&
          c.publicKey === object.otherPublicKey,
      )
    // The other member still holds the key: they hand it on.
    if (otherCurrent) return null
    // No key before every member has a key pair.
    if (object.other && !object.otherPublicKey) return null
    if (copies.length > 0) {
      await tx.delete(k).where(eq(objectColumn, object.id))
    }
    key = newObjectKey()
    await addCopy(tx, object, keys.userId, keys.publicKey!, key)
  }
  if (
    object.other &&
    object.otherPublicKey &&
    !copies.some(
      (c) =>
        c.memberUserId === object.other &&
        c.publicKey === object.otherPublicKey,
    )
  ) {
    await tx
      .delete(k)
      .where(and(eq(objectColumn, object.id), eq(k.memberUserId, object.other)))
    await addCopy(tx, object, object.other, object.otherPublicKey, key)
  }
  const textKey = objectTextKey(key)
  const ownNow = await tx
    .select({ sweptAt: k.sweptAt })
    .from(k)
    .where(and(eq(objectColumn, object.id), eq(k.memberUserId, keys.userId)))
  if (ownNow[0] && !ownNow[0].sweptAt) {
    const moved = await sweepObject(tx, object, textKey)
    await tx
      .update(k)
      .set({ sweptAt: new Date() })
      .where(and(eq(objectColumn, object.id), eq(k.memberUserId, keys.userId)))
    if (moved > 0) {
      logger.log(`Shared text moved under its object's key: ${moved} values`)
    }
  }
  return textKey
}

async function addCopy(
  tx: Db,
  object: SharedObject,
  memberUserId: string,
  publicKey: string,
  key: Buffer,
) {
  await tx.insert(sharedObjectKeysTable).values({
    ...(object.kind === 'link'
      ? { linkId: object.id }
      : { budgetId: object.id }),
    memberUserId,
    publicKey,
    wrappedKey: wrapObjectKey(key, publicKey, object.id, memberUserId),
  })
}

/**
 * Which values of an object the user may write, hence move: a claim's title
 * for the one who noted it, a dispute's word for the one who answers, a
 * budget's line names for either member, the spending labels of their own
 * months. The other member moves theirs at their own next request.
 */
const SWEEPS = {
  link: [
    { table: 'shared_claims', column: 'title' },
    { table: 'shared_claims', column: 'dispute_note' },
  ],
  budget: [
    { table: 'shared_budget_lines', column: 'name' },
    { table: 'shared_budget_spending', column: 'label' },
  ],
} as const

async function sweepObject(
  tx: Db,
  object: SharedObject,
  textKey: Buffer,
): Promise<number> {
  let moved = 0
  for (const entry of SWEEPS[object.kind]) {
    const column = sql.identifier(entry.column)
    const table = sql.identifier(entry.table)
    const objectColumn = sql.identifier(
      object.kind === 'link' ? 'link_id' : 'budget_id',
    )
    const owner =
      entry.table === 'shared_claims'
        ? entry.column === 'title'
          ? sql`(case when noted_by = 'creditor' then from_user_id else to_user_id end) = app_user_id()`
          : sql`(case when noted_by = 'creditor' then to_user_id else from_user_id end) = app_user_id()`
        : entry.table === 'shared_budget_spending'
          ? sql`exists (select 1 from shared_budget_months m where m.id = month_id and m.member_user_id = app_user_id())`
          : sql`true`
    const rows = await tx.execute<{ id: string; value: string }>(sql`
      select id, ${column} as value from ${table}
       where ${objectColumn} = ${object.id} and ${owner}
         and ${column} is not null
         and left(${column}, ${SHARED_TEXT_PREFIX.length}) <> ${SHARED_TEXT_PREFIX}`)
    const aad = encryptedColumnName(entry.table, entry.column)
    for (const row of rows) {
      const clear = isEncrypted(row.value)
        ? decryptField(aad, row.value)
        : row.value
      await tx.execute(sql`
        update ${table}
           set ${column} = ${encryptSharedText(textKey, object.id, aad, clear)}
         where id = ${row.id} and ${column} = ${row.value}`)
      moved += 1
    }
  }
  return moved
}
