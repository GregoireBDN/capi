import type postgres from 'postgres'
import {
  activeKeyring,
  blindIndex,
  decryptField,
  encryptField,
  isEncrypted,
  keyIdOf,
  type Keyring,
} from '#/common/encryption/field-encryption'
import { isUserText, USER_TEXT_PREFIX } from '#/common/encryption/user-text'
import {
  isSharedText,
  SHARED_TEXT_PREFIX,
} from '#/common/encryption/shared-text'
import '#/database/schema'
import {
  ENCRYPTED_COLUMNS,
  encryptedColumnName,
} from '#/database/schema/encrypted'

/**
 * Brings every encrypted column (#569) under the current key: values still in
 * clear (rows written before migration 0076) are encrypted, values under an
 * older key are decrypted and encrypted again (a rotation,
 * docs/runbooks/secrets-rotation.md), and blind indexes are recomputed.
 * Values under their user's own key (`ut:v1:`, #746) are not the server's
 * to read and are left alone. Then
 * validates each column's `<table>_<column>_encrypted` check, so Postgres
 * guarantees no clear text is left.
 *
 * Run by `migrate.ts` (deploy) and `pnpm db:migrate`, as the owner role, in
 * one transaction. As a superuser it writes with triggers off
 * (`session_replication_role = replica`): only ciphertext changes, so
 * `updated_at` and the write guards have nothing to say. Idempotent: a second
 * run finds nothing. Prints counts only, never a value.
 */
export async function encryptionSweep(
  client: postgres.Sql,
  ring: Keyring = activeKeyring(),
): Promise<number> {
  return client.begin((tx) => sweepIn(tx, ring))
}

/**
 * The sweep inside a transaction. `validate: false` leaves the checks as they
 * are (specs: validating locks every table).
 */
export async function sweepIn(
  tx: postgres.TransactionSql,
  ring: Keyring,
  { validate = true }: { validate?: boolean } = {},
): Promise<number> {
  const current = `enc:v1:${ring.current.id}:`
  let changed = 0
  const [{ rolsuper }] = await tx<{ rolsuper: boolean }[]>`
    select rolsuper from pg_roles where rolname = current_user`
  if (rolsuper) await tx`set local session_replication_role = replica`
  for (const entry of ENCRYPTED_COLUMNS) {
    const aad = encryptedColumnName(entry.table, entry.column)
    const rows = await tx<{ id: string; value: string }[]>`
      select id, ${tx(entry.column)} as value from ${tx(entry.table)}
       where ${tx(entry.column)} is not null
         and left(${tx(entry.column)}, ${current.length}) <> ${current}
         and left(${tx(entry.column)}, ${USER_TEXT_PREFIX.length}) <> ${USER_TEXT_PREFIX}
         and left(${tx(entry.column)}, ${SHARED_TEXT_PREFIX.length}) <> ${SHARED_TEXT_PREFIX}`
    for (const row of rows) {
      let clear: string
      if (isEncrypted(row.value)) {
        clear = decryptField(aad, row.value, ring)
      } else {
        clear = row.value
        if (entry.json) JSON.parse(clear) // written by migration 0076
      }
      const set: Record<string, string> = {
        [entry.column]: encryptField(aad, clear, ring),
      }
      if (entry.blindIndex) {
        set[entry.blindIndex] = blindIndex(aad, clear, ring)
      }
      await tx`update ${tx(entry.table)} set ${tx(set)} where id = ${row.id}`
      changed += 1
    }
    if (validate) {
      await tx.unsafe(
        `alter table "${entry.table}" validate constraint "${entry.table}_${entry.column}_encrypted"`,
      )
    }
  }
  if (rolsuper) await tx`set local session_replication_role = origin`
  return changed
}

/** Key ids still in use per column (a rotation's check). Counts only. */
export async function encryptionKeyUse(
  client: postgres.Sql,
): Promise<Record<string, Record<string, number>>> {
  const use: Record<string, Record<string, number>> = {}
  for (const entry of ENCRYPTED_COLUMNS) {
    const rows = await client<{ value: string }[]>`
      select ${client(entry.column)} as value from ${client(entry.table)}
       where ${client(entry.column)} is not null`
    const counts: Record<string, number> = {}
    for (const { value } of rows) {
      // A value under its user's key (#746), or its shared object's
      // (#750), is not the server's to read.
      const id = isUserText(value)
        ? 'utilisateur'
        : isSharedText(value)
          ? 'partagé'
          : (keyIdOf(value) ?? 'clair')
      counts[id] = (counts[id] ?? 0) + 1
    }
    use[encryptedColumnName(entry.table, entry.column)] = counts
  }
  return use
}
