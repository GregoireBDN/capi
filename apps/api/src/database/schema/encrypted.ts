import { BadRequestException } from '@nestjs/common'
import { customType } from 'drizzle-orm/pg-core'
import {
  decryptField,
  encryptField,
} from '#/common/encryption/field-encryption'
import {
  checkSharedValue,
  isSharedText,
  readSharedText,
} from '#/common/encryption/shared-text'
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
  /** The keyed hash is of the exact text, not of its lowercase. */
  indexExact?: boolean
  /**
   * A `jsonb` column (#839): a JSON value in clear, a JSON string holding
   * `ut:v1:…` (the value's JSON text under the key) once the user moved.
   */
  jsonb?: boolean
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
  /** That hash is of the exact text (default: its lowercase). */
  indexExact?: boolean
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
    indexExact: options.indexExact,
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

/**
 * A `jsonb` column under the user's key (#839: a frozen month report, an
 * import preview): a JSON value in clear before the user moved, then a JSON
 * string holding the value's JSON text as `ut:v1:…`. Read through Drizzle
 * only; SQL sees a string. Without the key it answers 423 (the code acts on
 * the value); a value no key opens any more reads as null.
 */
export function userJson<T>(table: string, column: string) {
  registerUserText({
    table,
    column,
    json: false,
    serverKey: false,
    jsonb: true,
  })
  const aad = encryptedColumnName(table, column)
  const columnOptions = { serverKey: false, strict: true }
  return customType<{ data: T; driverData: unknown }>({
    dataType: () => 'jsonb',
    toDriver: (value) => {
      const text = JSON.stringify(value)
      const stored = storeText(aad, text, columnOptions)
      return stored === text ? text : JSON.stringify(stored)
    },
    fromDriver: (value) => {
      const parsed = typeof value === 'string' ? parseJson(value) : value
      if (typeof parsed !== 'string') return parsed as T
      const text = readText(aad, parsed, columnOptions)
      if (text === parsed) return parsed as T
      if (text === UNREADABLE_TEXT) return null as T
      return JSON.parse(text) as T
    },
  })(column)
}

/** The driver hands `jsonb` parsed, raw SQL may hand its text. */
function parseJson(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

/* Text of shared objects (ADR 0011 B6, #750) -------------------------------- */

export interface SharedTextColumn {
  table: string
  column: string
  /** The column naming the shared object: a contact link or a shared budget. */
  objectColumn: 'link_id' | 'budget_id'
  /** Encrypted with the server's key before the object had a key (#569). */
  serverKey: boolean
}

/**
 * Every column of a shared table whose text goes under its object's key:
 * the sweep (`database/shared-keys.ts`), the data export and the database
 * rule (`refuse_clear_shared_text`) cover exactly these.
 */
export const SHARED_TEXT_COLUMNS: SharedTextColumn[] = []

/**
 * A `text` column of a shared table under its object's key (#750): the
 * services write what `sealShared` gives (`sk:v1:` once the object has a
 * key, clear text before), the app reads clear text through Drizzle. Same
 * rules as {@link userText}: never compared, sorted or grouped in SQL.
 */
export function sharedText(
  table: string,
  column: string,
  options: {
    objectColumn: SharedTextColumn['objectColumn']
    serverKey?: boolean
    maxLength?: number
  },
) {
  const serverKey = !!options.serverKey
  if (
    !SHARED_TEXT_COLUMNS.some((c) => c.table === table && c.column === column)
  ) {
    SHARED_TEXT_COLUMNS.push({
      table,
      column,
      objectColumn: options.objectColumn,
      serverKey,
    })
  }
  if (serverKey) register({ table, column, json: false })
  const aad = encryptedColumnName(table, column)
  const { maxLength } = options
  return customType<{ data: string; driverData: string }>({
    dataType: () => 'text',
    toDriver: (value) => {
      if (isSharedText(value)) return checkSharedValue(aad, value)
      if (maxLength !== undefined && value.length > maxLength) {
        throw new BadRequestException(`${aad} is too long`)
      }
      return serverKey ? encryptField(aad, value) : value
    },
    fromDriver: (value) => readSharedText(aad, value),
  })(column)
}
