import { currentMonth, shiftMonth } from '@capi/shared/calendar'
import { filedDocument } from '@capi/shared/document-look'
import type { FiledDocument } from '@capi/shared/document-look'
import type { CsvRows } from '@capi/shared/csv-rows'
import type { PrintedReceipt } from '@capi/shared/receipt-operation'
import { useQueries, useQuery } from '@tanstack/react-query'
import type { AccountDto } from '#/api/types.gen'
import { moduleOff } from '#/lib/pages'
import type { PickedFile } from '#/lib/pick-files'
import { accountsQuery, useModules } from '#/lib/queries'
import { importsQuery, takesImports } from '#/statements/queries'
import { seenQuery } from './look'
import { useProgress } from './progress'
import { keyOf } from '#/lib/phone-folders'
import { useGathered } from './shared-files'

/** A document of « Ranger ». */
export interface Filed extends FiledDocument {
  key: string
  file: PickedFile
  /** An export's first operations. */
  csv?: CsvRows
  /** What a receipt or an invoice prints. */
  receipt?: PrintedReceipt
  /** Capi could not be asked; asks again. */
  failed: boolean
  retry: () => void
}

/**
 * Every document waiting, what it is, and what was said of it so far: the
 * page only draws. An account archived meanwhile is asked again.
 */
export function useFiling(): {
  documents: Filed[]
  accounts: AccountDto[]
  payslips: boolean
  assistant: boolean
} {
  const files = useGathered()
  const { choices } = useProgress()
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
    queries: files.map((file) => seenQuery(file, modules.payslips)),
  })
  const month = shiftMonth(currentMonth(), -1)
  const documents = files.map((file, at): Filed => {
    const key = keyOf(file)
    const { data, isError, refetch } = seen[at]
    return {
      key,
      file,
      csv: data?.csv,
      receipt: data?.receipt,
      ...filedDocument(data, choices[key], context, { month, modules }),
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
