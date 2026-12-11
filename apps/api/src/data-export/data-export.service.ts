import { Injectable, Logger } from '@nestjs/common'
import { amount, text, toCsv, type CsvCell } from '#/common/csv'
import { sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { decryptField } from '#/common/encryption/field-encryption'
import { readText } from '#/common/encryption/user-text'
import { readSharedText } from '#/common/encryption/shared-text'
import {
  ENCRYPTED_COLUMNS,
  encryptedColumnName,
  SHARED_TEXT_COLUMNS,
  USER_TEXT_COLUMNS,
} from '#/database/schema/encrypted'
import { extraFiles, NOT_EXPORTED } from './account-and-shared'
import { zip, type ZipEntry } from './zip'
import { parisToday } from '#/common/calendar'

export { NOT_EXPORTED }

/**
 * Columns left out: `user_id` (the same on every row) and a wallet's public key,
 * which reveals its whole history (the owner keeps it in their wallet app).
 */
const LEFT_OUT_COLUMNS: Record<string, readonly string[]> = {
  crypto_wallet_keys: ['public_key', 'public_key_hash'],
  // A keyed hash of the contact's name (#746), nothing readable.
  contacts: ['name_index'],
  // The merchant's keyed hash and the names' copies for the jobs (#839,
  // #1027): names and merchants are exported in clear.
  recurring_items: [
    'merchant_key_index',
    'expected_raw_label',
    'expected_merchant',
  ],
  contact_charges: ['expected_raw_label', 'expected_merchant'],
  // The vault's titles and keys are encrypted (#789): the PDFs themselves
  // come in `documents/`, named by their title, when the vault is open.
  documents: ['title', 'file_key', 'content_hash'],
}

/** A vault document in clear, for the archive (#789). */
export interface ExportedDocument {
  title: string
  /** `YYYY-MM-DD`: the end of its period, or the day it was filed. */
  day: string
  /** `pdf`, or a receipt photo's own (#889). */
  extension?: string
  content: Buffer
}

/** `documents/2026-11-30 Relevé novembre.pdf`, unique within the archive. */
function documentPaths(documents: ExportedDocument[]): ZipEntry[] {
  const used = new Set<string>()
  return documents.map((document) => {
    const base = `${document.day} ${document.title}`
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .trim()
      .slice(0, 100)
    const extension = document.extension ?? 'pdf'
    let path = `documents/${base}.${extension}`
    for (let n = 2; used.has(path); n += 1)
      path = `documents/${base} (${n}).${extension}`
    used.add(path)
    return { path, content: document.content }
  })
}

/**
 * Clear text of an encrypted column's value: the server's key (#569) or the
 * user's (#746, the request's key), else the value.
 */
function readable(table: string, column: string, value: string | null) {
  if (value === null) return value
  const name = encryptedColumnName(table, column)
  // A shared object's text (#750): its key, opened by the request.
  if (
    SHARED_TEXT_COLUMNS.some((c) => c.table === table && c.column === column)
  ) {
    return readSharedText(name, value)
  }
  const own = USER_TEXT_COLUMNS.find(
    (c) => c.table === table && c.column === column,
  )
  if (own?.jsonb) {
    // A JSON value in clear, or a JSON string under the key (#839).
    const parsed: unknown = JSON.parse(value)
    return typeof parsed === 'string'
      ? readText(name, parsed, { serverKey: false })
      : value
  }
  if (own) return readText(name, value, { serverKey: own.serverKey })
  const encrypted = ENCRYPTED_COLUMNS.some(
    (c) => c.table === table && c.column === column,
  )
  return encrypted ? decryptField(name, value) : value
}

/**
 * Every query names the owner too: row-level security already keeps them to
 * the user's rows (ADR 0009), but an archive leaves the app, so it does not
 * rest on one lock (a superuser, as on a local database, bypasses it).
 */
const MINE = sql`user_id = app_user_id()`

/** Account types fed by bank imports (`BANK_ACCOUNT_TYPES`). */
const BANK_TYPES = ['checking', 'savings'] as const

/** What the « Mes données » screen shows before the download. */
export interface DataExportSummary {
  accounts: number
  transactions: number
  budgets: number
  envelopes: number
  receivables: number
  investments: number
}

type Column = {
  name: string
  type: string
}

/**
 * « Télécharger mes données » (#548, GDPR portability): every private table
 * of the signed-in user as a CSV, the bank rows of each bank account in the
 * app's standard import format, and a readable list of operations, in one
 * zip. It runs in the request's owner scope, so row-level security keeps it
 * to the user's own rows (ADR 0009). Cells are written with the shared CSV
 * rules (`@capi/shared` › `csv.ts`): text neutralised against formulas,
 * amounts in euros with a decimal comma. Logs counts only.
 */
@Injectable()
export class DataExportService {
  private readonly logger = new Logger(DataExportService.name)

  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db
  }

  async summary(): Promise<DataExportSummary> {
    const [row] = await this.db.execute<
      Record<keyof DataExportSummary, string>
    >(sql`
      select
        (select count(*) from accounts where ${MINE}) as accounts,
        (select count(*) from transactions where ${MINE}) as transactions,
        (select count(*) from budgets where ${MINE}) as budgets,
        (select count(*) from envelopes where ${MINE}) as envelopes,
        (select count(*) from receivables where ${MINE}) as receivables,
        (select count(*) from crypto_holdings where ${MINE})
          + (select count(distinct (s.account_id, l.security_id))
               from position_lines l
               join position_statements s on s.id = l.statement_id
              where l.user_id = app_user_id())
          as investments
    `)
    return {
      accounts: Number(row.accounts),
      transactions: Number(row.transactions),
      budgets: Number(row.budgets),
      envelopes: Number(row.envelopes),
      receivables: Number(row.receivables),
      investments: Number(row.investments),
    }
  }

  /**
   * The archive and its file name (`capi-<today>.zip`). `documents`: the
   * vault's PDFs in clear when the session opened it, null when closed.
   */
  async archive(
    now = new Date(),
    documents: ExportedDocument[] | null = null,
  ): Promise<{ fileName: string; zip: Buffer }> {
    const entries: ZipEntry[] = []
    let rows = 0

    for (const table of await this.privateTables()) {
      const file = await this.tableCsv(table)
      rows += file.rows
      entries.push({ path: `tables/${table}.csv`, content: file.csv })
    }
    const securities = await this.securitiesCsv()
    entries.push({ path: 'tables/securities.csv', content: securities })
    for (const file of extraFiles(now)) {
      const data = await this.db.execute<Record<string, string | null>>(
        file.query,
      )
      rows += data.length
      entries.push({ path: file.path, content: rowsCsv(file.tables[0], data) })
    }

    const statements = await this.bankStatements()
    entries.push(...statements)
    entries.push({ path: 'operations.csv', content: await this.operations() })
    if (documents) entries.push(...documentPaths(documents))

    const today = parisToday(now)
    entries.unshift({
      path: 'LISEZMOI.txt',
      content: readme(today, documents !== null),
    })
    this.logger.log(
      {
        files: entries.length,
        rows,
        statements: statements.length,
        documents: documents?.length ?? null,
      },
      'Data export built',
    )
    // A byte order mark, so that Excel reads the CSV files as UTF-8.
    const files = entries.map((e) =>
      e.path.endsWith('.csv') ? { ...e, content: `\uFEFF${e.content}` } : e,
    )
    return { fileName: `capi-${today}.zip`, zip: zip(files, now) }
  }

  /**
   * Tables holding the user's rows: row-level security forced and a
   * `user_id` (ADR 0009), less those `NOT_EXPORTED`. Read from the catalog, so
   * a new private table is exported without anyone thinking of it.
   */
  async privateTables(): Promise<string[]> {
    const tables = await this.db.execute<{ name: string }>(sql`
      select c.relname as name
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relkind = 'r'
         and c.relforcerowsecurity
         and exists (select 1 from pg_attribute a
                      where a.attrelid = c.oid and a.attname = 'user_id'
                        and not a.attisdropped)
       order by c.relname
    `)
    return tables.map((t) => t.name).filter((t) => !(t in NOT_EXPORTED))
  }

  private async columns(table: string): Promise<Column[]> {
    const left = LEFT_OUT_COLUMNS[table] ?? []
    const columns = await this.db.execute<Column>(sql`
      select a.attname as name, format_type(a.atttypid, a.atttypmod) as type
        from pg_attribute a
       where a.attrelid = ${`public.${table}`}::regclass
         and a.attnum > 0 and not a.attisdropped
       order by a.attnum
    `)
    return columns.filter((c) => c.name !== 'user_id' && !left.includes(c.name))
  }

  private async tableCsv(
    table: string,
  ): Promise<{ csv: string; rows: number }> {
    const columns = await this.columns(table)
    const names = columns.map((c) => c.name)
    const order = names.includes('created_at')
      ? sql`order by created_at, ${sql.identifier(names[0])}`
      : sql`order by ${sql.identifier(names[0])}`
    // Every value as text from Postgres: exact numerics, dates untouched.
    const select = sql.join(
      columns.map(
        (c) =>
          sql`${sql.identifier(c.name)}::text as ${sql.identifier(c.name)}`,
      ),
      sql`, `,
    )
    const data = await this.db.execute<Record<string, string | null>>(
      sql`select ${select} from ${sql.identifier(table)} where ${MINE} ${order}`,
    )
    const header = columns.map((c) => text(headerName(c)))
    const lines = data.map((row) =>
      columns.map((c) => cell(c, readable(table, c.name, row[c.name]))),
    )
    return { csv: toCsv([header, ...lines]), rows: data.length }
  }

  /** The securities the user's lines and dividends name (global rows). */
  private async securitiesCsv(): Promise<string> {
    const rows = await this.db.execute<Record<string, string | null>>(sql`
      select s.id::text as id, s.isin::text as isin,
             coalesce(l.name, s.name) as name, s.ticker, s.exchange
        from securities s
        left join security_labels l on l.security_id = s.id and l.${MINE}
       where s.id in (select security_id from position_lines where ${MINE})
          or s.id in (select security_id from dividends where ${MINE})
       order by s.isin
    `)
    const columns = ['id', 'isin', 'name', 'ticker', 'exchange']
    return toCsv([
      columns.map(text),
      ...rows.map((r) => columns.map((c) => text(r[c] ?? ''))),
    ])
  }

  /**
   * Bank rows of each bank account in the standard cash format
   * (`docs/domain/import-formats.md`): the bank's own amount and date, so
   * importing the file again into the same account adds nothing.
   */
  private async bankStatements(): Promise<ZipEntry[]> {
    const accounts = await this.db.execute<{ id: string; name: string }>(sql`
      select id::text as id, name from accounts
       where ${MINE} and type in (${sql.join(
         BANK_TYPES.map((t) => sql`${t}`),
         sql`, `,
       )})
       order by created_at, id
    `)
    const used = new Set<string>()
    const entries: ZipEntry[] = []
    for (const account of accounts) {
      const rows = await this.db.execute<{
        date: string
        amount: string
        label: string
        balance: string | null
        value_date: string | null
      }>(sql`
        select bank_booking_date::text as date, bank_amount_cents::text as amount,
               raw_label as label, balance_after_cents::text as balance,
               value_date::text as value_date
          from transactions
         where ${MINE} and account_id = ${account.id} and not manual
         order by bank_booking_date, created_at, id
      `)
      if (rows.length === 0) continue
      entries.push({
        path: `releves/${fileSlug(account.name, used)}.csv`,
        content: toCsv([
          ['date', 'amount', 'label', 'balance', 'value_date'].map(text),
          ...rows.map((r) => [
            text(r.date),
            cents(r.amount),
            text(readable('transactions', 'raw_label', r.label) ?? ''),
            cents(r.balance),
            text(r.value_date ?? ''),
          ]),
        ]),
      })
    }
    return entries
  }

  /** Every operation, readable in a spreadsheet: names instead of ids. */
  private async operations(): Promise<string> {
    const rows = await this.db.execute<{
      date: string
      account: string | null
      amount: string
      label: string
      kind: string
      category: string | null
      split: boolean
      note: string | null
    }>(sql`
      select t.booking_date::text as date, a.name as account,
             t.amount_cents::text as amount, t.raw_label as label,
             t.kind::text as kind, c.name as category,
             exists (select 1 from transaction_splits s
                      where s.transaction_id = t.id) as split,
             t.note
        from transactions t
        left join accounts a on a.id = t.account_id
        left join categories c on c.id = t.category_id
       where t.user_id = app_user_id()
       order by t.booking_date, t.created_at, t.id
    `)
    return toCsv([
      [
        'date',
        'compte',
        'montant',
        'libellé',
        'type',
        'catégorie',
        'ventilée',
        'note',
      ].map(text),
      ...rows.map((r) => [
        text(r.date),
        text(r.account ?? ''),
        cents(r.amount),
        text(readable('transactions', 'raw_label', r.label) ?? ''),
        text(r.kind),
        text(r.category ?? ''),
        text(r.split ? 'oui' : 'non'),
        text(readable('transactions', 'note', r.note) ?? ''),
      ]),
    ])
  }
}

/**
 * Rows read as text into a CSV, in the order of their columns: a name
 * ending in `_cents` is written in euros (`_eur`), an encrypted column of
 * `table` in clear.
 */
function rowsCsv(
  table: string,
  rows: Record<string, string | null>[] & { columns?: { name: string }[] },
) {
  // The driver names the columns even when no row came back.
  const names = rows.columns?.map((c) => c.name) ?? Object.keys(rows[0] ?? {})
  const columns: Column[] = names.map((name) => ({
    name,
    type: name.endsWith('_cents') ? 'bigint' : 'text',
  }))
  if (columns.length === 0) return ''
  return toCsv([
    columns.map((c) => text(headerName(c))),
    ...rows.map((row) =>
      columns.map((c) => cell(c, readable(table, c.name, row[c.name]))),
    ),
  ])
}

const isInteger = (type: string) =>
  type === 'bigint' || type === 'integer' || type === 'smallint'

/** `amount_cents` holds cents but is written in euros: `amount_eur`. */
function headerName(column: Column): string {
  return isInteger(column.type) && column.name.endsWith('_cents')
    ? `${column.name.slice(0, -'_cents'.length)}_eur`
    : column.name
}

function cell(column: Column, value: string | null): CsvCell {
  if (value === null) return text('')
  if (isInteger(column.type) && column.name.endsWith('_cents'))
    return cents(value)
  return text(value)
}

/** Integer cents read as text (`bigint`) → euros with a decimal comma. */
function cents(value: string | null): CsvCell {
  if (value === null) return amount(null)
  const n = Number(value)
  if (!Number.isSafeInteger(n)) throw new RangeError('Amount not in cents')
  return amount(n)
}

/** A file name from an account's name: ASCII, unique within the archive. */
function fileSlug(name: string, used: Set<string>): string {
  const base =
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'compte'
  let slug = base
  for (let i = 2; used.has(slug); i++) slug = `${base}-${i}`
  used.add(slug)
  return slug
}

function readme(today: string, withDocuments: boolean): string {
  return [
    `Capi · mes données au ${today}`,
    '',
    'operations.csv   toutes les opérations, avec leur compte et leur catégorie.',
    'releves/         les lignes bancaires de chaque compte courant ou livret, au',
    '                 format standard de Capi (date;amount;label;balance) :',
    '                 Relevés > importer le fichier dans le même compte.',
    'tables/          chaque table, telle que Capi la garde (une ligne par ligne) ;',
    '                 pour les tables partagées avec un proche (liens, dépenses,',
    '                 budgets partagés), votre côté seulement.',
    'compte/          votre profil, vos clés d’accès, sessions ouvertes, jetons',
    '                 d’accès et accès de Claude, et ce qu’ils ont appelé.',
    withDocuments
      ? 'documents/       les PDF de votre coffre, en clair : rangez-les en lieu sûr.'
      : 'documents/       absent : ouvrez le coffre (Documents) puis téléchargez à nouveau.',
    '',
    'Fichiers CSV séparés par « ; », encodés en UTF-8. Les montants sont en euros,',
    'virgule décimale (colonnes *_eur). Un texte qui commencerait par = + - ou @',
    'est précédé d’une apostrophe pour qu’un tableur ne le lise pas comme une formule.',
    'Clés publiques des portefeuilles crypto non incluses : gardez-les dans leur appli.',
    '',
  ].join('\r\n')
}
