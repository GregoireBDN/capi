import { currentMonth, shiftMonth } from '@capi/shared/calendar'
import type { CsvRows } from '@capi/shared/csv-rows'
import { filingReady } from '@capi/shared/document-filing'
import { filedDocument } from '@capi/shared/document-look'
import type { FiledDocument } from '@capi/shared/document-look'
import type { PrintedReceipt } from '@capi/shared/receipt-operation'
import { useQueries, useQuery } from '@tanstack/react-query'
import type { AccountDto } from '#/api'
import { importsQuery } from '#/components/import'
import { useModuleOn } from '#/lib/modules'
import { accountsQuery, isImportedAccount } from '#/lib/queries'
import { useFilingRun } from './filing-run'
import type { Added } from './filing-run'
import { seenQuery } from './look'

/** A document of « Ranger ». */
export interface Filed extends FiledDocument, Added {
  /** An export's first operations. */
  csv?: CsvRows
  /** What a receipt or an invoice prints. */
  receipt?: PrintedReceipt
  /** Capi could not be asked; asks again. */
  failed: boolean
  retry: () => void
}

export const isSeen = (
  filed: Filed,
): filed is Filed & { document: NonNullable<Filed['document']> } =>
  filed.document !== null

export const isReady = (filed: Filed) =>
  isSeen(filed) && filingReady(filed.document, filed.choice)

const NOTHING_SAID = { choices: {}, picked: null }

/** What each file is, and what was said of it so far: the pages only draw. */
export function useLooked(
  added: readonly Added[],
  {
    choices,
    picked,
  }: Pick<ReturnType<typeof useFilingRun>, 'choices' | 'picked'> = NOTHING_SAID,
) {
  const modules = {
    documents: useModuleOn('documents'),
    payslips: useModuleOn('salary'),
  }
  const assistant = useModuleOn('assistant')
  const held = useQuery(accountsQuery)
  const sent = useQuery(importsQuery)
  const accounts: AccountDto[] = (held.data ?? []).filter(
    (account) => isImportedAccount(account) && !account.archivedAt,
  )
  const context =
    held.isPending || sent.isPending
      ? null
      : { accounts, imports: sent.data ?? [], picked }
  const seen = useQueries({
    queries: added.map((each) => seenQuery(each, modules.payslips)),
  })
  const month = shiftMonth(currentMonth(), -1)
  const documents = added.map((each, at): Filed => {
    const { data, isError, refetch } = seen[at]
    return {
      ...each,
      csv: data?.csv,
      receipt: data?.receipt,
      ...filedDocument(data, choices[each.key], { context, month, modules }),
      failed: isError,
      retry: () => void refetch(),
    }
  })
  return { documents, accounts, payslips: modules.payslips, assistant }
}

/** Every document waiting in « Ranger ». */
export function useFiling() {
  const run = useFilingRun()
  return useLooked(run.documents, run)
}
