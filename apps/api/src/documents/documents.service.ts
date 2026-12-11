import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common'
import { and, desc, eq, isNotNull, like, sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { DatabaseService } from '#/database/database.service'
import {
  contentHash,
  decryptContent,
  decryptTitle,
  DocumentCryptoError,
  encryptContent,
  encryptTitle,
  newFileKey,
  type OpenKeys,
  openFileKey,
  SEALED_PREFIX,
  sealFileKey,
  wrapFileKey,
} from './document-crypto'
import { DocumentStorage } from './document-storage'
import { sniffMediaType } from './media-type'
import {
  PHOTO_DOCUMENT_KINDS,
  DOCUMENT_MAX_BYTES,
  DOCUMENTS_QUOTA_BYTES,
  type DocumentKind,
  type DocumentMediaType,
  type DocumentRow,
  documentsTable,
} from './documents.schema'
import { locked, type SessionKeys, VAULT_ERRORS } from './vault.service'

export const DOCUMENT_ERRORS = {
  NOT_PDF: 'Not a PDF',
  NOT_RECEIPT_FILE: 'Not a PDF or a photo',
  NOT_CANCELLATION: 'Only a cancellation proof names a subscription',
  TOO_LARGE: 'The document exceeds 10 MB',
  QUOTA: 'Vault full',
  EMPTY_TITLE: 'Title required',
} as const

export interface DocumentFields {
  kind: DocumentKind
  title: string
  accountId?: string | null
  importId?: string | null
  /** A receipt's operation (#889). */
  transactionId?: string | null
  /** A cancellation proof's subscription (#948). */
  recurringItemId?: string | null
  periodStart?: string | null
  periodEnd?: string | null
}

/** A document as the app lists it, its title decrypted. */
export interface DocumentView {
  id: string
  kind: DocumentKind
  title: string
  accountId: string | null
  importId: string | null
  transactionId: string | null
  recurringItemId: string | null
  mediaType: DocumentMediaType
  periodStart: string | null
  periodEnd: string | null
  sizeBytes: number
  createdAt: Date
}

function constraintOf(error: unknown): string | undefined {
  const e = error as
    | {
        constraint?: string
        constraint_name?: string
        cause?: { constraint?: string; constraint_name?: string }
      }
    | undefined
  // postgres.js names it `constraint_name` (the quota and foreign keys
  // answered 500 before #889).
  return (
    e?.constraint_name ??
    e?.cause?.constraint_name ??
    e?.constraint ??
    e?.cause?.constraint
  )
}

/** What a document is attached to: a receipt's operation, a proof's subscription. */
interface DocumentLink {
  column: 'transactionId' | 'recurringItemId'
  id: string
}

/** The kind each link belongs to (#889, #948). */
const LINK_KINDS = {
  transactionId: 'receipt',
  recurringItemId: 'cancellation',
} as const satisfies Record<DocumentLink['column'], DocumentKind>

function linkOf(fields: DocumentFields): DocumentLink | null {
  if (fields.transactionId)
    return { column: 'transactionId', id: fields.transactionId }
  if (fields.recurringItemId)
    return { column: 'recurringItemId', id: fields.recurringItemId }
  return null
}

/**
 * The document vault (#789): files a PDF (or a receipt's photo, #889) (encrypted by its own key, see
 * `document-crypto.ts`), lists, opens, renames, moves and deletes them.
 * Reading needs the keys of an open vault (`VaultService.use`); filing
 * needs only the session's data key or the user's public key. Runs in the
 * request's owner scope: row-level security keeps every query to the
 * user's rows. Never logs a title or a content; counts only.
 */
@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name)

  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(DocumentStorage) private readonly storage: DocumentStorage,
  ) {}

  /**
   * Files a PDF. The same PDF already in the vault is not kept twice: its
   * document is answered with `duplicate: true` (when the session holds the
   * data key; otherwise the next unlock finds it).
   */
  async file(
    keys: SessionKeys,
    content: Buffer,
    fields: DocumentFields,
  ): Promise<{ id: string; duplicate: boolean }> {
    if (content.length > DOCUMENT_MAX_BYTES) {
      throw new PayloadTooLargeException(DOCUMENT_ERRORS.TOO_LARGE)
    }
    // A photo only as a receipt (#889) or a cancellation proof (#948),
    // read from its bytes.
    const receipt = fields.kind === 'receipt'
    const photoKind = (
      PHOTO_DOCUMENT_KINDS as readonly DocumentKind[]
    ).includes(fields.kind)
    const mediaType = sniffMediaType(content)
    if (!mediaType || (!photoKind && mediaType !== 'application/pdf')) {
      throw new BadRequestException(
        photoKind ? DOCUMENT_ERRORS.NOT_RECEIPT_FILE : DOCUMENT_ERRORS.NOT_PDF,
      )
    }
    if (fields.transactionId && !receipt) {
      throw new BadRequestException('Only a receipt names an operation')
    }
    if (fields.recurringItemId && fields.kind !== 'cancellation') {
      throw new BadRequestException(DOCUMENT_ERRORS.NOT_CANCELLATION)
    }
    const link = linkOf(fields)
    const title = fields.title.trim()
    if (!title) throw new BadRequestException(DOCUMENT_ERRORS.EMPTY_TITLE)
    if (!keys.dataKey && !keys.publicKey) {
      throw locked(VAULT_ERRORS.NO_KEY)
    }
    const { userId } = keys
    const hash = keys.dataKey ? contentHash(keys.dataKey, content) : null
    if (hash) {
      const existing = await this.byHash(hash)
      if (existing) return this.duplicate(existing, link)
    }

    const id = randomUUID()
    const fileKey = newFileKey()
    await this.storage.write(
      userId,
      id,
      encryptContent(fileKey, content, userId, id),
    )
    try {
      // Its own savepoint: a refusal must not abort the request (#557).
      await this.db.db.transaction(async (tx) => {
        // One receipt per operation (#889), one proof per subscription
        // (#948): the one it had stays in the vault, unlinked.
        if (link) await this.unlink(tx, link)
        await tx.insert(documentsTable).values({
          id,
          kind: fields.kind,
          transactionId: link?.column === 'transactionId' ? link.id : null,
          recurringItemId: link?.column === 'recurringItemId' ? link.id : null,
          mediaType,
          title: encryptTitle(fileKey, title, userId, id),
          accountId: fields.accountId ?? null,
          importId: fields.importId ?? null,
          periodStart: fields.periodStart ?? null,
          periodEnd: fields.periodEnd ?? null,
          sizeBytes: content.length,
          contentHash: hash,
          fileKey: keys.dataKey
            ? wrapFileKey(keys.dataKey, fileKey, userId)
            : sealFileKey(keys.publicKey!, fileKey, userId),
        })
      })
    } catch (error) {
      await this.storage.remove(userId, id)
      const constraint = constraintOf(error)
      if (constraint === 'documents_quota') {
        throw new PayloadTooLargeException(DOCUMENT_ERRORS.QUOTA)
      }
      if (constraint === 'documents_user_id_content_hash_unique' && hash) {
        const existing = await this.byHash(hash)
        if (existing) return this.duplicate(existing, link)
      }
      if (constraint === 'documents_transaction_id_owner_fk') {
        throw new BadRequestException('Unknown transaction')
      }
      if (constraint === 'documents_recurring_item_id_owner_fk') {
        throw new BadRequestException('Unknown subscription')
      }
      if (constraint === 'documents_period') {
        throw new BadRequestException('Invalid period')
      }
      if (constraint === 'documents_account_id_owner_fk') {
        throw new BadRequestException('Unknown account')
      }
      if (constraint === 'documents_import_id_owner_fk') {
        throw new BadRequestException('Unknown import')
      }
      throw error
    }
    this.logger.log({ sealed: !keys.dataKey }, 'Document filed')
    return { id, duplicate: false }
  }

  private async byHash(
    hash: string,
  ): Promise<{ id: string; kind: DocumentKind } | undefined> {
    const [row] = await this.db.db
      .select({ id: documentsTable.id, kind: documentsTable.kind })
      .from(documentsTable)
      .where(eq(documentsTable.contentHash, hash))
    return row
  }

  /**
   * The same file already kept: a receipt filed again for an operation is
   * attached to it (#889), a cancellation proof filed again for a
   * subscription too (#948); any other document stays as it is.
   */
  private async duplicate(
    existing: { id: string; kind: DocumentKind },
    link: DocumentLink | null,
  ): Promise<{ id: string; duplicate: true }> {
    if (link && existing.kind === LINK_KINDS[link.column]) {
      try {
        await this.db.db.transaction(async (tx) => {
          await this.unlink(tx, link)
          await tx
            .update(documentsTable)
            .set({ [link.column]: link.id })
            .where(eq(documentsTable.id, existing.id))
        })
      } catch (error) {
        if (constraintOf(error) === 'documents_transaction_id_owner_fk') {
          throw new BadRequestException('Unknown transaction')
        }
        if (constraintOf(error) === 'documents_recurring_item_id_owner_fk') {
          throw new BadRequestException('Unknown subscription')
        }
        throw error
      }
    }
    return { id: existing.id, duplicate: true }
  }

  /**
   * Takes the receipt off an operation (#889), or the proof off a
   * subscription (#948); it stays in the vault.
   */
  private unlink(
    tx: Pick<DatabaseService['db'], 'update'>,
    link: DocumentLink,
  ) {
    return tx
      .update(documentsTable)
      .set({ [link.column]: null })
      .where(eq(documentsTable[link.column], link.id))
  }

  /**
   * Takes a cancellation proof off its subscription (#948); it stays in
   * the vault.
   */
  async unlinkDocument(id: string): Promise<void> {
    const updated = await this.db.db
      .update(documentsTable)
      .set({ recurringItemId: null })
      .where(eq(documentsTable.id, id))
      .returning({ id: documentsTable.id })
    if (updated.length === 0) throw new NotFoundException()
  }

  /** Bytes used and allowed, and how many documents (no key needed). */
  async usage(): Promise<{
    count: number
    usedBytes: number
    quotaBytes: number
  }> {
    const [row] = await this.db.db
      .select({
        count: sql<number>`count(*)::int`,
        used: sql<number>`coalesce(sum(${documentsTable.sizeBytes}), 0)::bigint`,
      })
      .from(documentsTable)
    return {
      count: Number(row?.count ?? 0),
      usedBytes: Number(row?.used ?? 0),
      quotaBytes: DOCUMENTS_QUOTA_BYTES,
    }
  }

  async list(keys: OpenKeys, userId: string): Promise<DocumentView[]> {
    const rows = await this.db.db
      .select()
      .from(documentsTable)
      .orderBy(
        desc(
          sql`coalesce(${documentsTable.periodEnd}, ${documentsTable.createdAt}::date)`,
        ),
        desc(documentsTable.createdAt),
      )
    return rows.map((row) => this.view(row, keys, userId))
  }

  private async row(id: string): Promise<DocumentRow> {
    const [row] = await this.db.db
      .select()
      .from(documentsTable)
      .where(eq(documentsTable.id, id))
    if (!row) throw new NotFoundException()
    return row
  }

  private view(row: DocumentRow, keys: OpenKeys, userId: string): DocumentView {
    let title: string
    try {
      title = decryptTitle(
        openFileKey(row.fileKey, keys, userId),
        row.title,
        userId,
        row.id,
      )
    } catch (error) {
      if (!(error instanceof DocumentCryptoError)) throw error
      title = ''
    }
    return {
      id: row.id,
      kind: row.kind,
      title,
      accountId: row.accountId,
      importId: row.importId,
      transactionId: row.transactionId,
      recurringItemId: row.recurringItemId,
      mediaType: row.mediaType,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      sizeBytes: row.sizeBytes,
      createdAt: row.createdAt,
    }
  }

  /** The PDF in clear and its title, for an open vault. */
  async open(
    id: string,
    keys: OpenKeys,
    userId: string,
  ): Promise<{
    title: string
    content: Buffer
    mediaType: DocumentMediaType
  }> {
    const row = await this.row(id)
    const fileKey = openFileKey(row.fileKey, keys, userId)
    const content = decryptContent(
      fileKey,
      await this.storage.read(userId, id),
      userId,
      id,
    )
    return {
      title: decryptTitle(fileKey, row.title, userId, id),
      content,
      mediaType: row.mediaType,
    }
  }

  async update(
    id: string,
    keys: OpenKeys,
    userId: string,
    changes: Partial<DocumentFields>,
  ): Promise<DocumentView> {
    const row = await this.row(id)
    const set: Partial<typeof documentsTable.$inferInsert> = {}
    if (changes.title !== undefined) {
      const title = changes.title.trim()
      if (!title) throw new BadRequestException(DOCUMENT_ERRORS.EMPTY_TITLE)
      set.title = encryptTitle(
        openFileKey(row.fileKey, keys, userId),
        title,
        userId,
        id,
      )
    }
    if (changes.kind !== undefined) set.kind = changes.kind
    if (changes.accountId !== undefined) set.accountId = changes.accountId
    if (changes.periodStart !== undefined) set.periodStart = changes.periodStart
    if (changes.periodEnd !== undefined) set.periodEnd = changes.periodEnd
    if (Object.keys(set).length === 0) return this.view(row, keys, userId)
    try {
      const [updated] = await this.db.db.transaction((tx) =>
        tx
          .update(documentsTable)
          .set(set)
          .where(eq(documentsTable.id, id))
          .returning(),
      )
      return this.view(updated, keys, userId)
    } catch (error) {
      if (constraintOf(error) === 'documents_period') {
        throw new BadRequestException('Invalid period')
      }
      if (constraintOf(error) === 'documents_account_id_owner_fk') {
        throw new BadRequestException('Unknown account')
      }
      // #889, #948: a photo, or a document on an operation or a
      // subscription, keeps its kind.
      if (
        constraintOf(error) === 'documents_image_kind' ||
        constraintOf(error) === 'documents_transaction_is_receipt' ||
        constraintOf(error) === 'documents_recurring_item_is_cancellation'
      ) {
        throw new BadRequestException('A receipt stays a receipt')
      }
      throw error
    }
  }

  async remove(id: string, userId: string): Promise<void> {
    const deleted = await this.db.db
      .delete(documentsTable)
      .where(eq(documentsTable.id, id))
      .returning({ id: documentsTable.id })
    if (deleted.length === 0) throw new NotFoundException()
    await this.storage.remove(userId, id)
  }

  /**
   * At unlock: the documents filed without the data key get their file key
   * wrapped by it and their content hash; one that turns out to be a PDF
   * already kept is dropped (the older one stays).
   */
  async settleSealed(keys: OpenKeys, userId: string): Promise<number> {
    const sealed = await this.db.db
      .select()
      .from(documentsTable)
      .where(like(documentsTable.fileKey, `${SEALED_PREFIX}%`))
    let settled = 0
    for (const row of sealed) {
      try {
        const fileKey = openFileKey(row.fileKey, keys, userId)
        const content = decryptContent(
          fileKey,
          await this.storage.read(userId, row.id),
          userId,
          row.id,
        )
        const hash = contentHash(keys.dataKey, content)
        const existing = await this.db.db
          .select({ id: documentsTable.id, kind: documentsTable.kind })
          .from(documentsTable)
          .where(
            and(
              eq(documentsTable.contentHash, hash),
              isNotNull(documentsTable.contentHash),
            ),
          )
        if (existing.length > 0) {
          await this.remove(row.id, userId)
          // A proof filed by Claude for a subscription (#948) moves its
          // link to the same file already kept.
          if (row.recurringItemId && existing[0]!.kind === 'cancellation') {
            await this.duplicate(existing[0]!, {
              column: 'recurringItemId',
              id: row.recurringItemId,
            })
          }
        } else {
          await this.db.db
            .update(documentsTable)
            .set({
              fileKey: wrapFileKey(keys.dataKey, fileKey, userId),
              contentHash: hash,
            })
            .where(eq(documentsTable.id, row.id))
        }
        settled += 1
      } catch (error) {
        // A damaged file stays sealed; it is still listed, without a title.
        if (!(error instanceof DocumentCryptoError)) throw error
      }
    }
    if (settled > 0) this.logger.log({ settled }, 'Sealed documents settled')
    return settled
  }

  /** The whole vault in clear (the data export, after an unlock). */
  async everything(
    keys: OpenKeys,
    userId: string,
  ): Promise<{ view: DocumentView; content: Buffer }[]> {
    const out: { view: DocumentView; content: Buffer }[] = []
    for (const view of await this.list(keys, userId)) {
      const { content } = await this.open(view.id, keys, userId)
      out.push({ view, content })
    }
    return out
  }
}
