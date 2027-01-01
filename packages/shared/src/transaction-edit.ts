import { centsToInput, parseEurosToCents } from './amounts'
import type { TransactionKind } from './transaction-labels'

/**
 * The fields of the transaction editor (#398, #435): what it shows of a
 * transaction, and what « Enregistrer » sends of them, only what changed.
 */

export type MoneyDirection = 'in' | 'out'

/** The fields as the editor holds them. */
export interface EditFields {
  kind: TransactionKind
  direction: MoneyDirection
  amount: string
  categoryId: string
  date: string
  label: string
  accountId: string
  isOneOff: boolean
  needsReview: boolean
  note: string
}

/** What the editor reads of a transaction. */
export interface EditedRow {
  kind: TransactionKind
  amountCents: number
  categoryId: string | null
  category: { name: string } | null
  bookingDate: string
  rawLabel: string
  accountId: string | null
  isOneOff: boolean
  needsReview: boolean
  note: string | null
  manual: boolean
  paidByContactName: string | null
}

/** The API's `UpdateManualTransactionDto`, as the fields fill it. */
export interface ManualFieldChanges {
  amountCents?: number
  direction?: MoneyDirection
  kind?: TransactionKind
  categoryId?: string | null
  bookingDate?: string
  label?: string | null
  accountId?: string
  isOneOff?: boolean
  note?: string | null
}

/** The API's `UpdateTransactionDto`, as the fields fill it. */
export interface RowFieldChanges {
  categoryId?: string | null
  kind?: TransactionKind
  needsReview?: boolean
  isOneOff?: boolean
  note?: string | null
}

/** A transaction's fields as the editor shows them. */
export function fieldsOf(item: EditedRow): EditFields {
  return {
    kind: item.kind,
    direction: item.amountCents > 0 ? 'in' : 'out',
    amount: centsToInput(Math.abs(item.amountCents)),
    categoryId: item.categoryId ?? '',
    date: item.bookingDate,
    // A label left to its default (the category name) shows as empty; a
    // bank row's label is the bank's, never edited.
    label:
      item.manual && item.rawLabel !== item.category?.name ? item.rawLabel : '',
    accountId: item.accountId ?? '',
    isOneOff: item.isOneOff,
    needsReview: item.needsReview,
    note: item.note ?? '',
  }
}

/** The amount the fields say, signed, or null while it is not valid. */
export function signedCents(fields: EditFields): number | null {
  const cents = parseEurosToCents(fields.amount)
  if (cents === null) return null
  return fields.direction === 'in' ? cents : -cents
}

const changed = (was: EditFields, fields: EditFields, key: keyof EditFields) =>
  fields[key] !== was[key]
const noteChanged = (was: EditFields, fields: EditFields) =>
  fields.note.trim() !== was.note.trim()

/** What changed of a transaction entered by hand: any of its fields. */
function manualChanges(
  item: EditedRow,
  was: EditFields,
  fields: EditFields,
): ManualFieldChanges {
  const manual: ManualFieldChanges = {}
  const cents = parseEurosToCents(fields.amount)
  const amountChanged =
    cents !== parseEurosToCents(was.amount) ||
    fields.direction !== was.direction
  if (amountChanged && cents !== null) {
    manual.amountCents = cents
    manual.direction = fields.direction
  }
  if (changed(was, fields, 'kind')) manual.kind = fields.kind
  if (changed(was, fields, 'categoryId')) {
    manual.categoryId = fields.categoryId || null
  }
  if (changed(was, fields, 'date')) manual.bookingDate = fields.date
  if (changed(was, fields, 'label')) manual.label = fields.label.trim() || null
  // « Quelqu’un a payé pour moi » has no account of the owner's.
  if (changed(was, fields, 'accountId') && item.paidByContactName === null) {
    manual.accountId = fields.accountId
  }
  if (fields.isOneOff !== was.isOneOff) manual.isOneOff = fields.isOneOff
  if (noteChanged(was, fields)) manual.note = fields.note.trim() || null
  return manual
}

/**
 * What changed of a bank row: its category, flags and note only; its amount
 * and day are the bank's (#398, refused by the API and the database).
 */
function bankChanges(was: EditFields, fields: EditFields): RowFieldChanges {
  const changes: RowFieldChanges = {}
  if (changed(was, fields, 'categoryId')) {
    changes.categoryId = fields.categoryId || null
    // « Sans catégorie »: the kind chosen with its tile (#368).
    if (!fields.categoryId) changes.kind = fields.kind
  } else if (!fields.categoryId && changed(was, fields, 'kind')) {
    changes.kind = fields.kind
  }
  if (fields.isOneOff !== was.isOneOff) changes.isOneOff = fields.isOneOff
  if (noteChanged(was, fields)) changes.note = fields.note.trim()
  return changes
}

/**
 * What the fields changed, each part with the semantics of its own route:
 * `manual` for a transaction entered by hand, `changes` for a bank row and
 * for « À revoir ». `manual` is absent and `changes` empty when nothing did.
 */
export function fieldChanges(
  item: EditedRow,
  was: EditFields,
  fields: EditFields,
): { manual?: ManualFieldChanges; changes: RowFieldChanges } {
  const manual = item.manual ? manualChanges(item, was, fields) : {}
  const changes = item.manual ? {} : bankChanges(was, fields)
  if (fields.needsReview !== was.needsReview) {
    changes.needsReview = fields.needsReview
  }
  return Object.keys(manual).length > 0 ? { manual, changes } : { changes }
}

/** Every field of a transaction entered by hand, as the API takes them. */
export interface ManualFields {
  amountCents: number
  direction: MoneyDirection
  kind: TransactionKind
  categoryId: string | null
  bookingDate: string
  label: string
  accountId: string | undefined
  isOneOff: boolean
  note: string | null
}

/**
 * Every field of a transaction entered by hand, as sent to create it again
 * (undo of a deletion) or to put it back as it was (undo of an edit).
 */
export function manualBody(item: EditedRow): ManualFields {
  return {
    amountCents: Math.abs(item.amountCents),
    direction: item.amountCents > 0 ? 'in' : 'out',
    kind: item.kind,
    categoryId: item.categoryId,
    bookingDate: item.bookingDate,
    label: item.rawLabel,
    accountId: item.accountId ?? undefined,
    isOneOff: item.isOneOff,
    note: item.note,
  }
}

/** The same to create it again: « Juste pour moi » (#1879) stays. */
export const recreateBody = (
  item: EditedRow & { justForMe: boolean },
): ManualFields & { justForMe?: true } => ({
  ...manualBody(item),
  ...(item.justForMe ? { justForMe: true } : {}),
})
