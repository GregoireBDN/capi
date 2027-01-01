/**
 * Looking at the documents brought into Capi before they are filed (#1640,
 * #1647), for the app and the web: what the API says of each one, asked
 * once, and what « Ranger » shows of it. Nothing is written.
 */

import type { ApiRefusal } from './crypto-sources'
import { csvRows } from './csv-rows'
import type { CsvRows } from './csv-rows'
import { filingPlaces, firstFiling, partMonth } from './document-filing'
import type {
  FilingChoice,
  FilingDocument,
  FilingModules,
  FilingPart,
  FilingPlace,
} from './document-filing'
import { uploadErrorMessage } from './import-errors'
import {
  buildQueue,
  IMPORT_MAX_BYTES,
  isPdfFile,
  isPhotoFile,
  isStatementFile,
} from './import-queue'
import type {
  DroppedFile,
  IdentifiedDocument,
  QueuedFile,
} from './import-queue'
import type { PrintedReceipt } from './receipt-operation'

/** What the API said of a document, asked once. */
export interface Seen<TFile extends QueuedFile = QueuedFile> {
  dropped: DroppedFile<TFile>
  /** An export's first operations. */
  csv?: CsvRows
  /** A payslip Capi reads: its month and who paid it. */
  payslip?: { month: string; employer: string }
  /** What a receipt or an invoice prints. */
  receipt?: PrintedReceipt
}

type SizedFile = QueuedFile & { size?: number | null }

/** How the app or the web asks the API. */
export interface DocumentReader<TFile> {
  identify: (file: TFile) => Promise<IdentifiedDocument>
  readPayslip: (
    file: TFile,
  ) => Promise<{ payslip: { payMonth: string; employer: string } }>
  inspect: (file: TFile) => Promise<Parameters<typeof csvRows>[0]>
  /** The API's answer in a failed call; null: not an API refusal. */
  refusal: (error: unknown) => ApiRefusal | null
}

/** What the vault keeps at most. */
const KEPT_MAX_BYTES = 10 * 1024 * 1024
/** Neither read nor kept by Capi: another program may read it. */
const UNREAD = 'Capi ne sait pas le lire'
const UNKNOWN: IdentifiedDocument = { kind: 'unknown', statements: [] }

/** The API reads so many files a minute: the next ones wait their turn. */
export const isTooMany = (refusal: ApiRefusal | null): boolean =>
  refusal?.status === 429

/** A refusal of the file itself; anything else is asked again. */
function refusedFile(refusal: ApiRefusal | null, error: unknown): ApiRefusal {
  if (refusal?.status !== 400 && refusal?.status !== 413) throw error
  return refusal
}

async function lookAtPdf<TFile extends SizedFile>(
  file: TFile,
  payslips: boolean,
  { identify, readPayslip, refusal }: DocumentReader<TFile>,
): Promise<Seen<TFile>> {
  const size = file.size ?? 0
  // Too large to be read, not to be kept.
  if (size > IMPORT_MAX_BYTES) return { dropped: { file, identified: UNKNOWN } }
  try {
    const identified = await identify(file)
    if (identified.locked)
      return { dropped: { file, error: 'Protégé par un mot de passe' } }
    const read =
      identified.kind === 'payslip' && payslips
        ? await readPayslip(file).catch((error: unknown) => {
            if (isTooMany(refusal(error))) throw error
            return null
          })
        : null
    return {
      dropped: { file, identified },
      receipt: identified.receipt,
      payslip: read
        ? { month: read.payslip.payMonth, employer: read.payslip.employer }
        : undefined,
    }
  } catch (error) {
    refusedFile(refusal(error), error)
    // Too many pages to be read: the user says what it is.
    return { dropped: { file, identified: UNKNOWN } }
  }
}

/** What Capi can say of a file. Throws when the API gave no answer. */
export async function lookAtDocument<TFile extends SizedFile>(
  file: TFile,
  payslips: boolean,
  reader: DocumentReader<TFile>,
): Promise<Seen<TFile>> {
  const photo = isPhotoFile(file)
  if ((photo || isPdfFile(file)) && (file.size ?? 0) > KEPT_MAX_BYTES)
    return { dropped: { file, error: 'Plus de 10 Mo' } }
  // Nothing reads a photo: it is kept as a receipt (#1676).
  if (photo) return { dropped: { file, identified: UNKNOWN } }
  if (isPdfFile(file)) return lookAtPdf(file, payslips, reader)
  if (!isStatementFile(file)) return { dropped: { file, error: UNREAD } }
  if ((file.size ?? 0) > IMPORT_MAX_BYTES)
    return { dropped: { file, error: 'Plus de 5 Mo' } }
  try {
    return {
      dropped: { file, csv: true },
      csv: csvRows(await reader.inspect(file)),
    }
  } catch (error) {
    const refused = refusedFile(reader.refusal(error), error)
    return { dropped: { file, error: uploadErrorMessage(refused) } }
  }
}

/** The accounts an import may go to, and the imports before it. */
export interface FilingContext {
  accounts: readonly { id: string; type: string }[]
  imports: readonly { accountId: string; fileName: string; createdAt: string }[]
  /** The account they were added to, on its page or beside the file. */
  picked?: string | null
}

const onlyAccount = ({ accounts }: FilingContext) =>
  accounts.length === 1 ? (accounts[0]?.id ?? null) : null

/** What a document is, each statement of it with its account's guess. */
export function documentOf(
  { dropped, csv, payslip }: Seen,
  context: FilingContext,
): FilingDocument {
  if ('error' in dropped) return { kind: 'blocked', reason: dropped.error }
  const items = buildQueue([dropped], {
    picked: null,
    ...context,
    fallback: onlyAccount(context) ?? '',
  })
  if (items[0]?.kind === 'payslip')
    return {
      kind: 'payslip',
      month: payslip?.month ?? null,
      employer: payslip?.employer ?? null,
    }
  const said = 'identified' in dropped ? dropped.identified.statements : []
  if (isPhotoFile(dropped.file)) return { kind: 'photo' }
  const parts = items.flatMap((item, at): FilingPart[] =>
    item.kind === 'statement'
      ? [
          {
            index: item.statement,
            accountKind: item.accountKind,
            accountId: item.accountId,
            month: csv ? csv.month : partMonth(said[at]?.periodEnd),
            rowCount: csv ? csv.count : (said[at]?.rowCount ?? null),
          },
        ]
      : [],
  )
  if (parts.length === 0) return { kind: 'unknown' }
  return { kind: 'statement', csv: csv !== undefined, parts }
}

/** What Capi cannot do anything with, once the vault is switched off. */
const NO_PLACE: FilingDocument = { kind: 'blocked', reason: UNREAD }

/**
 * Whether an assistant may make something of it (#1676): a PDF Capi does not
 * know, which prints no total either, or a file it takes nowhere. Never one
 * it could open smaller or without its password.
 */
export const isUnread = (
  document: FilingDocument,
  receipt: PrintedReceipt | undefined,
): boolean =>
  document.kind === 'blocked'
    ? document.reason === UNREAD
    : document.kind === 'unknown' && !receipt

/** A document of « Ranger », as far as Capi has looked at it. */
export interface FiledDocument {
  /** Null until Capi has looked at it. */
  document: FilingDocument | null
  /** Where it may go. */
  places: readonly FilingPlace[]
  choice: FilingChoice
}

/**
 * What it is, where it may go, and what was said of it so far. An account
 * archived since is asked again. `context` null: not known yet.
 */
export function filedDocument(
  seen: Seen | undefined,
  said: FilingChoice | undefined,
  {
    context,
    month,
    modules,
  }: {
    context: FilingContext | null
    /** The month a paper goes to unless told otherwise. */
    month: string
    modules: FilingModules
  },
): FiledDocument {
  const found = seen && context ? documentOf(seen, context) : null
  const places = found ? filingPlaces(found, modules) : []
  const document =
    found && found.kind !== 'blocked' && places.length === 0 ? NO_PLACE : found
  const accountId = context && onlyAccount(context)
  const choice =
    said ??
    firstFiling(document ?? NO_PLACE, {
      accountId,
      month,
      receipt: seen?.receipt,
    })
  const known = (id: string | null) =>
    context?.accounts.some((account) => account.id === id) ? id : null
  return {
    document,
    places,
    choice: { ...choice, accountIds: choice.accountIds.map(known) },
  }
}
