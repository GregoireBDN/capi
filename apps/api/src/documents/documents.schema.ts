import { sql } from 'drizzle-orm'
import {
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { ownerColumn } from '#/database/schema/owner'

export const DOCUMENT_KINDS = [
  'bank_statement',
  'payslip',
  'other',
  'receipt',
  'cancellation',
] as const
export type DocumentKind = (typeof DOCUMENT_KINDS)[number]

export const documentKindEnum = pgEnum('document_kind', DOCUMENT_KINDS)

/** What a document's file is: a PDF, or a photo for a receipt (#889) or a cancellation proof (#948). */
export const DOCUMENT_MEDIA_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
] as const
export type DocumentMediaType = (typeof DOCUMENT_MEDIA_TYPES)[number]

/** At most 10 MB per document (#789). */
/** The kinds that may be a photo: a receipt (#889), a cancellation proof (#948). */
export const PHOTO_DOCUMENT_KINDS = [
  'receipt',
  'cancellation',
] as const satisfies readonly DocumentKind[]

export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024
/** At most 1 GB of documents per user (#789), checked by the database. */
export const DOCUMENTS_QUOTA_BYTES = 1024 * 1024 * 1024

/**
 * The document vault (#789): one row per PDF (or receipt photo, #889) kept, its content encrypted on
 * disk (`DOCUMENTS_DIR/<user_id>/<id>`) by its own file key. The file key
 * is stored only wrapped by the user's data key (`uk:v1:`) or sealed to
 * their public key (`pk:v1:`) when it was filed without the data key; the
 * title is encrypted by the file key. Kind, account, import, period and
 * size stay in clear (ADR 0011 B keeps dates and links in clear).
 */
export const documentsTable = pgTable(
  'documents',
  {
    ...coreColumns,
    userId: ownerColumn(),
    kind: documentKindEnum('kind').notNull(),
    /** The account it belongs to; composite foreign key in the migration. */
    accountId: uuid('account_id'),
    /** The import it was filed with; composite foreign key in the migration. */
    importId: uuid('import_id'),
    /** A receipt's operation (#889); composite foreign key in the migration. */
    transactionId: uuid('transaction_id'),
    /**
     * A cancellation proof's subscription (#948); composite foreign key in
     * the migration.
     */
    recurringItemId: uuid('recurring_item_id'),
    /** What the file is: a PDF, or an image for a receipt (#889) or a cancellation proof (#948). */
    mediaType: text('media_type')
      .$type<DocumentMediaType>()
      .notNull()
      .default('application/pdf'),
    /** The days it covers (a statement's period, a payslip's month). */
    periodStart: date('period_start', { mode: 'string' }),
    periodEnd: date('period_end', { mode: 'string' }),
    /** The PDF's size in clear, in bytes. */
    sizeBytes: integer('size_bytes').notNull(),
    /** Encrypted by the file key (`dt:v1:`). */
    title: text('title').notNull(),
    /**
     * HMAC of the content under a key of the data key (hex): the same PDF
     * is kept once. Null while the file key is sealed (filed without the
     * data key): the next unlock computes it.
     */
    contentHash: varchar('content_hash', { length: 64 }),
    /** The file key, wrapped (`uk:v1:`) or sealed (`pk:v1:`). */
    fileKey: text('file_key').notNull(),
  },
  (table) => [
    index('documents_user_id_period_start_index').on(
      table.userId,
      table.periodStart,
    ),
    uniqueIndex('documents_user_id_content_hash_unique')
      .on(table.userId, table.contentHash)
      .where(sql`${table.contentHash} is not null`),
    // #889: one receipt per operation.
    uniqueIndex('documents_user_id_transaction_id_unique')
      .on(table.userId, table.transactionId)
      .where(sql`${table.transactionId} is not null`),
    // #948: one cancellation proof per subscription.
    uniqueIndex('documents_user_id_recurring_item_id_unique')
      .on(table.userId, table.recurringItemId)
      .where(sql`${table.recurringItemId} is not null`),
    check(
      'documents_media_type',
      sql`${table.mediaType} in (${sql.raw(DOCUMENT_MEDIA_TYPES.map((type) => `'${type}'`).join(', '))})`,
    ),
    // #889, #948: a photo only as a receipt or a cancellation proof, and only
    // a receipt names an operation. (`kind::text`: the enum value is new in
    // the same migration.)
    check(
      'documents_image_kind',
      sql`${table.mediaType} = 'application/pdf' or ${table.kind}::text in ('receipt', 'cancellation')`,
    ),
    check(
      'documents_transaction_is_receipt',
      sql`${table.transactionId} is null or ${table.kind}::text = 'receipt'`,
    ),
    // #948: only a cancellation proof names a subscription.
    check(
      'documents_recurring_item_is_cancellation',
      sql`${table.recurringItemId} is null or ${table.kind}::text = 'cancellation'`,
    ),
    check(
      'documents_size',
      sql`${table.sizeBytes} between 1 and ${sql.raw(String(DOCUMENT_MAX_BYTES))}`,
    ),
    check(
      'documents_period',
      sql`(${table.periodStart} is null) = (${table.periodEnd} is null) and (${table.periodStart} is null or ${table.periodStart} <= ${table.periodEnd})`,
    ),
    check('documents_title_encrypted', sql`${table.title} like 'dt:v1:%'`),
    check(
      'documents_file_key_wrapped',
      sql`${table.fileKey} like 'uk:v1:%' or ${table.fileKey} like 'pk:v1:%'`,
    ),
    check(
      'documents_hash_once_wrapped',
      sql`(${table.contentHash} is null) = (${table.fileKey} like 'pk:v1:%') and (${table.contentHash} is null or ${table.contentHash} ~ '^[0-9a-f]{64}$')`,
    ),
  ],
)

export type DocumentRow = typeof documentsTable.$inferSelect
