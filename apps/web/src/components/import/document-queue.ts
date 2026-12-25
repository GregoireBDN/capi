import type { AccountDto, IdentifiedDocumentDto, ImportSummaryDto } from '#/api'
import { guessAccountId } from '@capi/shared/statements'

/**
 * Files dropped together (#793), one entry each in the order they were
 * dropped (a statement PDF of several accounts: one entry per account), each
 * opening its own preview in turn.
 */
export type QueueItem =
  | {
      kind: 'statement'
      file: File
      /** The statement of a PDF of several accounts; none for a CSV. */
      statement?: number
      /** Its kind, for a statement PDF (the accounts the picker offers). */
      accountKind?: 'checking' | 'savings'
      /** Where it goes; null: the owner is asked. */
      accountId: string | null
    }
  | { kind: 'payslip'; file: File }
  /** Capi cannot read it: the Claude route, never a guess. */
  | { kind: 'unknown'; file: File }
  /** The file could not be read at all (too large, does not add up…). */
  | { kind: 'error'; file: File; message: string }

/** What the drop area learnt about each file. */
export type DroppedFile =
  | { file: File; identified: IdentifiedDocumentDto }
  /** A CSV: read as a bank export, its account from its name. */
  | { file: File; csv: true }
  | { file: File; error: string }

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

/**
 * The queue of a drop. A statement's account: the one its number was
 * imported into, else the name guess (one statement in the file only),
 * else the only account of its kind, else `fallback` for a CSV and nobody
 * (asked) for a PDF.
 */
export function buildQueue(
  dropped: readonly DroppedFile[],
  context: {
    accounts: readonly AccountDto[]
    imports: readonly ImportSummaryDto[]
    /** The account chosen in the drop area by hand, if any. */
    picked: string | null
    /** The account shown in the drop area. */
    fallback: string
  },
): QueueItem[] {
  const { accounts, imports, picked, fallback } = context
  const known = (id: string | null | undefined) =>
    id && accounts.some((a) => a.id === id) ? id : null
  const ofKind = (id: string | null, kind: string) =>
    known(id) && accounts.find((a) => a.id === id)?.type === kind ? id : null

  return dropped.flatMap((entry): QueueItem[] => {
    const { file } = entry
    if ('error' in entry) return [{ kind: 'error', file, message: entry.error }]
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
