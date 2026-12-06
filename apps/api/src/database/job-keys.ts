import { eq } from 'drizzle-orm'
import { userKeysTable } from '#/auth/keys/user-keys.schema'
import type { TextKeys } from '#/common/encryption/user-text'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'

/**
 * What a job holds of a user's keys (ADR 0011 B5, #749): their public key
 * only, to seal what it writes once they moved (`sealed-text.ts`). It reads
 * none of their labels, notes or names. Set by `DatabaseService.asOwner`.
 */
export async function jobTextKeys(
  db: PostgresJsDatabase<Record<string, unknown>>,
  userId: string,
): Promise<TextKeys> {
  const [row] = await db
    .select({
      encryptedAt: userKeysTable.textEncryptedAt,
      publicKey: userKeysTable.publicKey,
    })
    .from(userKeysTable)
    .where(eq(userKeysTable.userId, userId))
  return {
    userId,
    textKey: null,
    encrypted: !!row?.encryptedAt,
    job: true,
    publicKey: row?.publicKey ?? null,
  }
}
