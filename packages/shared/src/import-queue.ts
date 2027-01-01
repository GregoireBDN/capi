/**
 * Files added together to Relevés (#793), for the web and the phone: what
 * each one is and the account it goes to. A file is the browser's `File` or
 * what the phone's picker hands over.
 */

import { monthOf } from './calendar'
import type { PrintedReceipt } from './receipt-operation'
import { guessAccountId } from './statements'

/** What the rules read of a file. */
export interface QueuedFile {
  name: string
  /** Its media type, when the device says it. */
  type?: string | null
}

/** What the API says of a PDF. */
export interface IdentifiedDocument {
  kind: 'bank_statement' | 'payslip' | 'unknown'
  /** With `unknown`: it opens with a password only. */
  locked?: boolean
  /** With `unknown`: what a receipt or an invoice prints. */
  receipt?: PrintedReceipt
  statements: {
    index: number
    accountKind: 'checking' | 'savings'
    accountId: string | null
    matchedBy: 'number' | 'kind' | null
    /** Its last day, `YYYY-MM-DD`, and how many operations it holds. */
    periodEnd?: string | null
    rowCount?: number
  }[]
}

/**
 * Files dropped together (#793), one entry each in the order they were
 * dropped (a statement PDF of several accounts: one entry per account), each
 * opening its own preview in turn.
 */
export type QueueItem<TFile extends QueuedFile = QueuedFile> =
  | {
      kind: 'statement'
      file: TFile
      /** The statement of a PDF of several accounts; none for a CSV. */
      statement?: number
      /** Its kind, for a statement PDF (the accounts the picker offers). */
      accountKind?: 'checking' | 'savings'
      /** Where it goes; null: the owner is asked. */
      accountId: string | null
      /** `YYYY-MM` it ends in and its operations, when the file says so. */
      month?: string | null
      rowCount?: number | null
    }
  | { kind: 'payslip'; file: TFile; month?: string | null }
  /** Capi cannot read it: the Claude route, never a guess. */
  | {
      kind: 'unknown'
      file: TFile
      /** A statement already in the vault, its operations still to be read. */
      kept?: boolean
    }
  /** The file could not be read at all (too large, does not add up…). */
  | {
      kind: 'error'
      file: TFile
      message: string
      /** The network's doing, not the file's: it can be looked at again. */
      again?: boolean
    }

/** What the drop area learnt about each file. */
export type DroppedFile<TFile extends QueuedFile = QueuedFile> =
  | { file: TFile; identified: IdentifiedDocument }
  /** A CSV: read as a bank export, its account from its name. */
  | { file: TFile; csv: true }
  | { file: TFile; error: string; again?: boolean }

export function isPdfFile(file: QueuedFile): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

/** The photos the vault keeps, as a receipt (#889, #1676). */
const PHOTO_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
}

/** A photo's media type from its name; null for any other file. */
export const photoType = (name: string): string | null =>
  PHOTO_TYPES[/\.(\w+)$/.exec(name)?.[1].toLowerCase() ?? ''] ?? null

export const isPhotoFile = ({ name, type }: QueuedFile): boolean =>
  type?.startsWith('image/')
    ? Object.values(PHOTO_TYPES).includes(type)
    : photoType(name) !== null

/** What a file picker offers: what Capi reads, and what it keeps. */
export const DOCUMENT_TYPES = [
  'application/pdf',
  'text/csv',
  'text/comma-separated-values',
  ...new Set(Object.values(PHOTO_TYPES)),
]
/** The same for a web page: Excel's name for a CSV, and the endings too. */
export const DOCUMENT_ACCEPT = [
  ...DOCUMENT_TYPES,
  'application/vnd.ms-excel',
  ...['pdf', 'csv', ...Object.keys(PHOTO_TYPES)].map((ending) => `.${ending}`),
].join(',')

/**
 * The queue of a drop. A statement's account: the one its number was
 * imported into, else the name guess (one statement in the file only),
 * else the only account of its kind, else `fallback` for a CSV and nobody
 * (asked) for a PDF.
 */
export function buildQueue<TFile extends QueuedFile>(
  dropped: readonly DroppedFile<TFile>[],
  context: {
    accounts: readonly { id: string; type: string }[]
    imports: readonly {
      accountId: string
      fileName: string
      createdAt: string
    }[]
    /** The account chosen in the drop area by hand, if any. */
    picked: string | null
    /** The account shown in the drop area. */
    fallback: string
  },
): QueueItem<TFile>[] {
  const { accounts, imports, picked, fallback } = context
  const known = (id: string | null | undefined) =>
    id && accounts.some((a) => a.id === id) ? id : null
  const ofKind = (id: string | null, kind: string) =>
    known(id) && accounts.find((a) => a.id === id)?.type === kind ? id : null

  return dropped.flatMap((entry): QueueItem<TFile>[] => {
    const { file } = entry
    if ('error' in entry) {
      const { error: message, again } = entry
      return [{ kind: 'error', file, message, ...(again && { again }) }]
    }
    if ('csv' in entry) {
      const accountId =
        known(picked) ??
        known(guessAccountId(file.name, imports, accounts)) ??
        known(fallback)
      return [{ kind: 'statement', file, accountId }]
    }
    const { identified } = entry
    if (identified.kind === 'payslip') return [{ kind: 'payslip', file }]
    if (identified.kind === 'unknown') return [{ kind: 'unknown', file }]
    const single = identified.statements.length === 1
    return identified.statements.map((statement) => {
      const byNumber =
        statement.matchedBy === 'number' ? known(statement.accountId) : null
      const byName = single
        ? (ofKind(picked, statement.accountKind) ??
          ofKind(
            guessAccountId(file.name, imports, accounts) ?? null,
            statement.accountKind,
          ))
        : null
      return {
        kind: 'statement',
        file,
        statement: statement.index,
        accountKind: statement.accountKind,
        accountId: byNumber ?? byName ?? known(statement.accountId),
        month: statement.periodEnd ? monthOf(statement.periodEnd) : null,
        rowCount: statement.rowCount ?? null,
      }
    })
  })
}

/** The icon family and the short word of an entry, for the strip. */
export function queueLabel(item: QueueItem): string {
  switch (item.kind) {
    case 'statement':
      return isPdfFile(item.file) ? 'Relevé' : 'Export'
    case 'payslip':
      return 'Fiche de paie'
    case 'unknown':
      return 'Inconnu'
    case 'error':
      return 'Illisible'
  }
}

/** A bank export (.csv) or a statement PDF (#790). */
export function isStatementFile(file: QueuedFile): boolean {
  return (
    /\.(csv|pdf)$/i.test(file.name) ||
    (file.type ?? '').includes('csv') ||
    file.type === 'application/pdf'
  )
}

/** Largest file the API reads (mirrors `IMPORT_FILE_MAX_BYTES`). */
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024
