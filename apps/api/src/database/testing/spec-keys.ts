import { userKeysTable } from '#/auth/keys/user-keys.schema'
import { newDataKey, newKeyPair, wrap } from '#/common/encryption/user-keys'
import {
  textKeyOf,
  type TextKeys,
  withTextKeys,
} from '#/common/encryption/user-text'
import type { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import { ensureSharedKeys, loadSharedKeys } from '#/database/shared-keys'

type Db = DatabaseService['db']

/** A spec user's keys (#745), made without a password. */
export interface SpecKeys {
  userId: string
  dataKey: Buffer
  publicKey: string
  privateKey: Buffer
}

/** Gives `userId` a key pair in `user_keys` (synthetic, no wrapper). */
export async function giveSpecKeys(tx: Db, userId: string): Promise<SpecKeys> {
  const dataKey = newDataKey()
  const pair = newKeyPair()
  await tx.insert(userKeysTable).values({
    userId,
    publicKey: pair.publicKey,
    wrappedPrivateKey: wrap(dataKey, pair.privateKey, userId, 'private-key'),
  })
  return { userId, dataKey, ...pair }
}

/**
 * Runs `fn` as a request of `userId` would (`OwnerScopeInterceptor`): as
 * that user, with their keys (`locked`: a session that could not open
 * them), their shared objects' keys loaded, made or handed on first (#750).
 */
export async function asSpecRequest<T>(
  tx: Db,
  keys: SpecKeys,
  fn: () => Promise<T>,
  { locked = false }: { locked?: boolean } = {},
): Promise<T> {
  const { userId } = keys
  await setOwner(tx, userId)
  const textKeys: TextKeys = {
    userId,
    textKey: locked ? null : textKeyOf(keys.dataKey),
    encrypted: false,
    publicKey: keys.publicKey,
    privateKey: locked ? null : keys.privateKey,
  }
  const copies = await loadSharedKeys(tx, textKeys)
  await ensureSharedKeys(tx, textKeys, copies)
  return withTextKeys(textKeys, fn)
}
