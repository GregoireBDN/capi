/**
 * Filing the documents brought into Capi (#1640), one at a time (the owner,
 * 2026-12-29: « les documents un par un, c'est pas mal »): what each one is
 * as far as Capi can say, where it may go, what is still to be said, and
 * what filing it does.
 */

import { monthOf, monthWord } from './calendar'
import { documentPlace } from './documents'
import type { DocumentKind } from './documents'
import { fileTitle } from './file-title'
import { payslipFiling } from './payslip-vault'
import { plural } from './plural'
import type { PrintedReceipt } from './receipt-operation'
import { formatShortDay } from './statements'
import type { TodoLine } from './todos'

export type FilingPlace = 'statement' | 'payslip' | 'receipt' | 'other'

export const PLACE_NAMES: Record<FilingPlace, string> = {
  statement: 'Relevé',
  payslip: 'Paie',
  receipt: 'Justificatif',
  other: 'Autre',
}

/** One account's statement in a document. */
export interface FilingPart {
  /** Its place in a PDF of several accounts; none for a CSV. */
  index?: number
  accountKind?: 'checking' | 'savings'
  /** Where Capi would send it; null: the user is asked. */
  accountId: string | null
  /** `YYYY-MM` it ends in. */
  month: string | null
  rowCount: number | null
}

/** What a document is, as far as Capi can say. */
export type FilingDocument =
  /** A statement Capi reads: a bank's PDF, or an export. */
  | { kind: 'statement'; csv: boolean; parts: FilingPart[] }
  /** A payslip Capi reads. */
  | { kind: 'payslip'; month: string | null; employer: string | null }
  /** A PDF Capi does not know: the user says what it is. */
  | { kind: 'unknown' }
  /** A photo: a receipt, the only thing the vault keeps one as (#889). */
  | { kind: 'photo' }
  /** Nothing can be done with it: a password, too large… and why. */
  | { kind: 'blocked'; reason: string }

/** What the user said of a document, before anything is sent. */
export interface FilingChoice {
  place: FilingPlace | null
  /** The account of each part, one for a document Capi does not read. */
  accountIds: (string | null)[]
  month: string | null
  /** A receipt's operation. */
  transactionId: string | null
}

/** The modules that are on. */
export interface FilingModules {
  documents: boolean
  payslips: boolean
}

const ALL: readonly FilingPlace[] = ['statement', 'payslip', 'receipt', 'other']

/**
 * Where a document may go. An export is only ever a statement, and so is a
 * PDF of several accounts, a photo only ever a receipt; without the
 * documents module there is no vault, so only what Capi reads has a place.
 */
export function filingPlaces(
  document: FilingDocument,
  { documents, payslips }: FilingModules,
): readonly FilingPlace[] {
  if (document.kind === 'blocked') return []
  if (document.kind === 'statement') {
    if (document.csv || document.parts.length > 1 || !documents)
      return ['statement']
    return ALL
  }
  if (document.kind === 'photo') return documents ? ['receipt'] : []
  if (documents) return ALL
  return document.kind === 'payslip' && payslips ? ['payslip'] : []
}

/** What Capi recognised, as the place it goes to; null: the user is asked. */
export function placeOf(
  document: FilingDocument,
  receipt: PrintedReceipt | undefined,
): FilingPlace | null {
  switch (document.kind) {
    case 'statement':
    case 'payslip':
      return document.kind
    case 'photo':
      return 'receipt'
    case 'unknown':
      return receipt ? 'receipt' : null
    case 'blocked':
      return null
  }
}

/** What the screen opens on: what Capi recognised, else nothing chosen. */
export function firstFiling(
  document: FilingDocument,
  {
    accountId,
    month,
    receipt,
  }: {
    accountId: string | null
    month: string
    /** What it prints, when it reads like a receipt: one until told otherwise. */
    receipt?: PrintedReceipt
  },
): FilingChoice {
  return {
    place: placeOf(document, receipt),
    accountIds:
      document.kind === 'statement'
        ? document.parts.map((part) => part.accountId)
        : [accountId],
    month: (document.kind === 'payslip' && document.month) || month,
    transactionId: null,
  }
}

/** Whether Capi reads the document as what it is filed as. */
export const isRead = (
  document: FilingDocument,
  place: FilingPlace | null,
  payslips: boolean,
): boolean =>
  document.kind === place && (document.kind !== 'payslip' || payslips)

/** Whether nothing more is to be said. */
export function filingReady(
  document: FilingDocument,
  choice: FilingChoice,
): boolean {
  if (document.kind === 'blocked') return true
  switch (choice.place) {
    case null:
      return false
    case 'statement':
      return choice.accountIds.every((id) => id !== null)
    case 'receipt':
      return choice.transactionId !== null
    case 'payslip':
    case 'other':
      return true
  }
}

/** What filing a document does. */
export type FilingAct =
  /** Its preview, then its operations: one a part. */
  | { do: 'import'; parts: (FilingPart & { accountId: string })[] }
  /** Its figures, checked in the payslip's panel, which keeps the PDF. */
  | { do: 'payslip' }
  | {
      do: 'keep'
      fields: {
        kind: DocumentKind
        title: string
        accountId?: string
        periodStart?: string
        periodEnd?: string
        transactionId?: string
      }
    }
  /** Left where it is. */
  | { do: 'leave' }

const VAULT_TITLE_MAX = 120

/** What the vault is told of a document Capi does not read. */
function keptAs(
  place: FilingPlace,
  { accountIds, month, transactionId }: FilingChoice,
  name: string,
): Extract<FilingAct, { do: 'keep' }>['fields'] {
  if (place === 'payslip' && month) return payslipFiling(month)
  const title = fileTitle(
    name,
    place === 'receipt' ? 'Justificatif' : 'Document',
  ).slice(0, VAULT_TITLE_MAX)
  if (place === 'receipt' && transactionId)
    return { kind: 'receipt', title, transactionId }
  const kind = place === 'statement' ? 'bank_statement' : place
  const { accountId, periodStart, periodEnd } = documentPlace(
    kind,
    accountIds[0] ?? '',
    month ?? '',
  )
  return {
    kind,
    title,
    ...(accountId && { accountId }),
    ...(periodStart && periodEnd && { periodStart, periodEnd }),
  }
}

/** What « Terminer » does with a document, from what was said of it. */
export function filingAct(
  document: FilingDocument,
  choice: FilingChoice,
  { name, payslips }: { name: string; payslips: boolean },
): FilingAct {
  const { place, accountIds } = choice
  if (!place || document.kind === 'blocked' || !filingReady(document, choice))
    return { do: 'leave' }
  if (!isRead(document, place, payslips))
    return { do: 'keep', fields: keptAs(place, choice, name) }
  if (document.kind !== 'statement') return { do: 'payslip' }
  return {
    do: 'import',
    parts: document.parts.flatMap((part, at) => {
      const accountId = accountIds[at]
      return accountId ? [{ ...part, accountId }] : []
    }),
  }
}

/** « Octobre », the month alone at the start of a line. */
export const monthAlone = (month: string): string => {
  const word = monthWord(month)
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/** « Octobre », under its account; « 24 opérations » when there are several. */
export function partLine(part: FilingPart, several: boolean): string | null {
  if (part.rowCount !== null && (several || part.month === null))
    return plural(part.rowCount, 'opération')
  return part.month && monthAlone(part.month)
}

/** What Capi says it recognised, on the document. */
export function recognisedWords(
  document: FilingDocument | null,
): string | null {
  if (document?.kind === 'payslip') return 'Fiche de paie'
  if (document?.kind === 'statement' && !document.csv) return 'Relevé CIC'
  return null
}

/** The accounts of the statement's kind, all of them when none is. */
export function accountsOf<TAccount extends { type: string }>(
  accounts: readonly TAccount[],
  part: FilingPart | null,
): readonly TAccount[] {
  const kind = part?.accountKind
  const same = accounts.filter(({ type }) => !kind || type === kind)
  return same.length > 0 ? same : accounts
}

/** What waits to be filed, as a line of « À faire ». */
export function waitingLine(
  count: number,
  /** The day the last one came. */
  day: string,
  today: string,
): TodoLine {
  return {
    key: 'documents',
    tone: 'primary',
    title: 'Documents à ranger',
    aside:
      day === today
        ? 'Importés aujourd’hui'
        : `Importés le ${formatShortDay(day, today.slice(0, 4))}`,
    count,
  }
}

/** The month a part ends in, from its last day. */
export const partMonth = (periodEnd: string | null | undefined) =>
  periodEnd ? monthOf(periodEnd) : null
