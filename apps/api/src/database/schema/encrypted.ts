import { customType } from 'drizzle-orm/pg-core'
import {
  decryptField,
  encryptField,
} from '#/common/encryption/field-encryption'

/**
 * Columns encrypted at rest with the server-side key (#569): the app reads
 * and writes them in clear through Drizzle, Postgres only ever holds
 * `enc:v1:…` (checked by `<table>_<column>_encrypted`). Every one is listed
 * in {@link ENCRYPTED_COLUMNS}, which the sweep (`database/encryption-sweep.ts`)
 * and the data export read.
 *
 * Read them only through Drizzle (`db.select`, `db.query`, `.returning()`):
 * raw SQL (`sql\`…\``, `db.execute`) sees the ciphertext. Never compare or
 * sort them in SQL: each write draws a new IV.
 */

export interface EncryptedColumn {
  table: string
  column: string
  /** Holds JSON (a list), not a plain string. */
  json: boolean
  /** Column holding its blind index, if any (`blindIndex`). */
  blindIndex?: string
}

export const ENCRYPTED_COLUMNS: EncryptedColumn[] = []

function register(entry: EncryptedColumn) {
  if (
    !ENCRYPTED_COLUMNS.some(
      (c) => c.table === entry.table && c.column === entry.column,
    )
  ) {
    ENCRYPTED_COLUMNS.push(entry)
  }
}

/** Associated data of a column's values: `table.column`. */
export const encryptedColumnName = (table: string, column: string) =>
  `${table}.${column}`

/** A `text` column holding an encrypted string. */
export function encryptedText(
  table: string,
  column: string,
  options: { blindIndex?: string } = {},
) {
  register({ table, column, json: false, ...options })
  const aad = encryptedColumnName(table, column)
  return customType<{ data: string; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => encryptField(aad, value),
    fromDriver: (value) => decryptField(aad, value),
  })(column)
}

/** A `text` column holding an encrypted JSON list of strings. */
export function encryptedStringList(table: string, column: string) {
  register({ table, column, json: true })
  const aad = encryptedColumnName(table, column)
  return customType<{ data: string[]; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => encryptField(aad, JSON.stringify(value)),
    fromDriver: (value) => {
      const list: unknown = JSON.parse(decryptField(aad, value))
      return Array.isArray(list) ? list.map(String) : []
    },
  })(column)
}
