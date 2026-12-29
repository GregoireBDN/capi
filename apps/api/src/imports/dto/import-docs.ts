import {
  type ImportSource,
  TRANSACTION_KINDS,
} from '#/database/schema/domain-enums'
import type { IssueCellField } from '#/common/files/parse-issue'
import type { PreviewRowStatus } from '#/imports/preview/preview.types'

export const ISSUE_CELL_FIELDS = [
  'date',
  'valueDate',
  'amount',
  'debit',
  'credit',
  'label',
  'balance',
] as const satisfies readonly IssueCellField[]

/** Sources that can be uploaded through `POST /imports/preview`. */
export const UPLOAD_SOURCES = [
  'cic_csv',
  'standard_csv',
  'csv_profile',
  'cic_pdf',
  'bnp_csv',
  'lcl_csv',
  'trade_republic_csv',
] as const satisfies readonly ImportSource[]
export type UploadSource = (typeof UPLOAD_SOURCES)[number]

export const IMPORT_STATUSES = ['pending', 'committed'] as const
export type ImportStatus = (typeof IMPORT_STATUSES)[number]

export const PREVIEW_ROW_STATUSES = [
  'new',
  'duplicate',
  'conflict',
] as const satisfies readonly PreviewRowStatus[]

export const CONFLICT_ACTIONS = ['import', 'skip'] as const
export type ConflictAction = (typeof CONFLICT_ACTIONS)[number]

/** Upper bound on the commit arrays (a 5 MB file holds far fewer rows). */
export const MAX_ROW_ENTRIES = 100_000

export const KIND_DOC = {
  enum: TRANSACTION_KINDS,
  enumName: 'TransactionKind',
} as const

// --- Upload ------------------------------------------------------------------
