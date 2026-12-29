import { csvRows } from '@capi/shared/csv-rows'
import type { CsvRows } from '@capi/shared/csv-rows'
import { partMonth } from '@capi/shared/document-filing'
import type { FilingDocument, FilingPart } from '@capi/shared/document-filing'
import { uploadErrorMessage } from '@capi/shared/import-errors'
import {
  buildQueue,
  IMPORT_MAX_BYTES,
  isPdfFile,
  isStatementFile,
} from '@capi/shared/import-queue'
import type { DroppedFile, IdentifiedDocument } from '@capi/shared/import-queue'
import type { PrintedReceipt } from '@capi/shared/receipt-operation'
import { queryOptions } from '@tanstack/react-query'
import type { AccountDto, ImportSummaryDto } from '#/api/types.gen'
import { keyOf } from '#/lib/phone-folders'
import type { PickedFile } from '#/lib/pick-files'
import { ApiError, isSignedOut } from '#/lib/session-fetch'
import { readPayslipPdf } from '#/salary/queries'
import { identifyFile, inspectFile, refusal } from '#/statements/queries'

/** What the API said of a document, asked once. */
export interface Seen {
  dropped: DroppedFile<PickedFile>
  /** An export's first operations. */
  csv?: CsvRows
  /** A payslip Capi reads: its month and who paid it. */
  payslip?: { month: string; employer: string }
  /** What a receipt or an invoice prints. */
  receipt?: PrintedReceipt
}

/** What the vault keeps at most. */
const KEPT_MAX_BYTES = 10 * 1024 * 1024
const UNKNOWN: IdentifiedDocument = { kind: 'unknown', statements: [] }

/** The API reads so many files a minute. */
const tooMany = (error: unknown): error is ApiError =>
  error instanceof ApiError && error.status === 429

/** A refusal of the file itself; anything else is asked again. */
function refusedFile(error: unknown) {
  const why = refusal(error)
  if (why?.status !== 400 && why?.status !== 413) throw error
  return why
}

async function lookAtPdf(file: PickedFile, payslips: boolean): Promise<Seen> {
  if ((file.size ?? 0) > KEPT_MAX_BYTES)
    return { dropped: { file, error: 'Plus de 10 Mo' } }
  // Too large to be read, not to be kept.
  if ((file.size ?? 0) > IMPORT_MAX_BYTES)
    return { dropped: { file, identified: UNKNOWN } }
  try {
    const identified = await identifyFile(file)
    if (identified.locked)
      return { dropped: { file, error: 'Protégé par un mot de passe' } }
    const read =
      identified.kind === 'payslip' && payslips
        ? await readPayslipPdf(file).catch((error: unknown) => {
            if (tooMany(error)) throw error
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
    refusedFile(error)
    // Too many pages to be read: the user says what it is.
    return { dropped: { file, identified: UNKNOWN } }
  }
}

async function lookAt(file: PickedFile, payslips: boolean): Promise<Seen> {
  if (isPdfFile(file)) return lookAtPdf(file, payslips)
  if (!isStatementFile(file))
    return { dropped: { file, error: 'Ni PDF ni CSV' } }
  if ((file.size ?? 0) > IMPORT_MAX_BYTES)
    return { dropped: { file, error: 'Plus de 5 Mo' } }
  try {
    return {
      dropped: { file, csv: true },
      csv: csvRows(await inspectFile(file)),
    }
  } catch (error) {
    return { dropped: { file, error: uploadErrorMessage(refusedFile(error)) } }
  }
}

const WAITS = 8
export const seenQuery = (file: PickedFile, payslips: boolean) =>
  queryOptions({
    queryKey: ['filing', keyOf(file), payslips],
    queryFn: () => lookAt(file, payslips),
    // Many shared at once: the API reads so many a minute, the next ones wait.
    retry: (count, error) =>
      count < (tooMany(error) ? WAITS : 2) && !isSignedOut(error),
    retryDelay: (count, error) =>
      tooMany(error) ? (error.retryAfter ?? 15) * 1000 : 1000 * 2 ** count,
    staleTime: Infinity,
    gcTime: Infinity,
  })

/** What a document is, each statement of it with its account's guess. */
export function documentOf(
  { dropped, csv, payslip }: Seen,
  context: { accounts: AccountDto[]; imports: ImportSummaryDto[] },
): FilingDocument {
  if ('error' in dropped) return { kind: 'blocked', reason: dropped.error }
  const { accounts } = context
  const fallback = accounts.length === 1 ? (accounts[0]?.id ?? '') : ''
  const items = buildQueue([dropped], { ...context, picked: null, fallback })
  if (items[0]?.kind === 'payslip')
    return {
      kind: 'payslip',
      month: payslip?.month ?? null,
      employer: payslip?.employer ?? null,
    }
  const said = 'identified' in dropped ? dropped.identified.statements : []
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
