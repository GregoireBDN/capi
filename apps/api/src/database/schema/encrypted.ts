import { BadRequestException } from '@nestjs/common'
import { customType } from 'drizzle-orm/pg-core'
import {
  decryptField,
  encryptField,
} from '#/common/encryption/field-encryption'
import {
  LOCKED_TEXT,
  readText,
  storeText,
  UNREADABLE_TEXT,
} from '#/common/encryption/user-text'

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

/* Text under the user's own key (ADR 0011 B2, #746) ------------------------ */

export interface UserTextColumn {
  table: string
  column: string
  /** Holds JSON (a list), not a plain string. */
  json: boolean
  /** Encrypted with the server's key before (#569). */
  serverKey: boolean
  /** Column holding a keyed hash of the text under the user's key. */
  userIndex?: string
}

/**
 * Every column whose text moves under the user's key: the sweep
 * (`text-sweep.ts`) and the database rule (`refuse_clear_user_text`, its
 * triggers) cover exactly these.
 */
export const USER_TEXT_COLUMNS: UserTextColumn[] = []

function registerUserText(entry: UserTextColumn) {
  if (
    !USER_TEXT_COLUMNS.some(
      (c) => c.table === entry.table && c.column === entry.column,
    )
  ) {
    USER_TEXT_COLUMNS.push(entry)
  }
}

export interface UserTextOptions {
  /** Encrypted with the server's key until the user moves (#569). */
  serverKey?: boolean
  /** Without the key, reading answers 423 rather than « Verrouillé ». */
  strict?: boolean
  /** Server-key blind index column (`blindIndex`, wallet keys). */
  blindIndex?: string
  /** Column holding a keyed hash under the user's key (`userTextIndex`). */
  userIndex?: string
  /**
   * Longest text, in characters: the database checks it only while the
   * text is clear, so it is checked here before encrypting.
   */
  maxLength?: number
}

/**
 * A `text` column under the user's own key (#746): the app reads and writes
 * clear text through Drizzle, Postgres holds `ut:v1:…` once the user moved
 * (before: clear text, or `enc:v1:…` with `serverKey`). Same rules as
 * {@link encryptedText}: Drizzle only, never compared, sorted or grouped in
 * SQL.
 */
export function userText(
  table: string,
  column: string,
  options: UserTextOptions = {},
) {
  const serverKey = !!options.serverKey
  registerUserText({
    table,
    column,
    json: false,
    serverKey,
    userIndex: options.userIndex,
  })
  if (serverKey) {
    register({ table, column, json: false, blindIndex: options.blindIndex })
  }
  const aad = encryptedColumnName(table, column)
  const columnOptions = { serverKey, strict: options.strict }
  const { maxLength } = options
  return customType<{ data: string; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => {
      if (maxLength !== undefined && value.length > maxLength) {
        throw new BadRequestException(`${aad} is too long`)
      }
      return storeText(aad, value, columnOptions)
    },
    fromDriver: (value) => readText(aad, value, columnOptions),
  })(column)
}

/**
 * A view's column that shows a {@link userText} column of `table` (the
 * `transaction_lines` view): read only, with the source column's key.
 */
export function userTextOf(table: string, column: string, name = column) {
  const aad = encryptedColumnName(table, column)
  const columnOptions = { serverKey: false }
  return customType<{ data: string; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => storeText(aad, value, columnOptions),
    fromDriver: (value) => readText(aad, value, columnOptions),
  })(name)
}

/** A JSON list of strings under the user's key (a contact's words). */
export function userTextList(table: string, column: string) {
  registerUserText({ table, column, json: true, serverKey: true })
  register({ table, column, json: true })
  const aad = encryptedColumnName(table, column)
  const columnOptions = { serverKey: true }
  return customType<{ data: string[]; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => storeText(aad, JSON.stringify(value), columnOptions),
    fromDriver: (value) => {
      const text = readText(aad, value, columnOptions)
      if (text === LOCKED_TEXT || text === UNREADABLE_TEXT) return []
      const list: unknown = JSON.parse(text)
      return Array.isArray(list) ? list.map(String) : []
    },
  })(column)
}
