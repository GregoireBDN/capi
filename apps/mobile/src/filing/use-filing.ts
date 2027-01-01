import { currentMonth, shiftMonth } from '@capi/shared/calendar'
import { filedDocument } from '@capi/shared/document-look'
import type { FiledDocument } from '@capi/shared/document-look'
import type { CsvRows } from '@capi/shared/csv-rows'
import type { PrintedReceipt } from '@capi/shared/receipt-operation'
import { useQueries, useQuery } from '@tanstack/react-query'
import type { AccountDto } from '#/api/types.gen'
import { moduleOff } from '#/lib/pages'
import { accountsQuery, useModules } from '#/lib/queries'
import { importsQuery, takesImports } from '#/statements/queries'
import { seenQuery } from './look'
import type { Added } from './look'
import { useProgress } from './progress'
import { keyOf } from '#/lib/phone-folders'
import { useGathered } from './shared-files'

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

const NOTHING_SAID = {}

/** What each document is, and what was said of it so far: pages only draw. */
export function useLooked(
  added: readonly Added[],
  choices: ReturnType<typeof useProgress>['choices'] = NOTHING_SAID,
): {
  documents: Filed[]
  accounts: AccountDto[]
  payslips: boolean
  assistant: boolean
} {
  const isOn = useModules()
  const modules = {
    documents: isOn('documents'),
    payslips: !moduleOff('/salary', isOn),
  }
  const held = useQuery(accountsQuery)
  const sent = useQuery(importsQuery)
  const accounts = (held.data ?? []).filter(takesImports)
  const context =
    held.isPending || sent.isPending
      ? null
      : { accounts, imports: sent.data ?? [] }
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
  return {
    documents,
    accounts,
    payslips: modules.payslips,
    assistant: isOn('assistant'),
  }
}

/**
 * Every document waiting in « Ranger ». An account archived meanwhile is
 * asked again.
 */
export function useFiling() {
  const files = useGathered()
  const { choices } = useProgress()
  return useLooked(
    files.map((file) => ({ key: keyOf(file), file })),
    choices,
  )
}
