import { currentMonth, shiftMonth } from '@capi/shared/calendar'
import { filingPlaces, firstFiling } from '@capi/shared/document-filing'
import type {
  FilingChoice,
  FilingDocument,
  FilingPlace,
} from '@capi/shared/document-filing'
import type { CsvRows } from '@capi/shared/csv-rows'
import type { PrintedReceipt } from '@capi/shared/receipt-operation'
import { useQueries, useQuery } from '@tanstack/react-query'
import type { AccountDto } from '#/api/types.gen'
import { moduleOff } from '#/lib/pages'
import type { PickedFile } from '#/lib/pick-files'
import { accountsQuery, useModules } from '#/lib/queries'
import { importsQuery, takesImports } from '#/statements/queries'
import { documentOf, seenQuery } from './look'
import { useProgress } from './progress'
import { keyOf } from '#/lib/phone-folders'
import { useGathered } from './shared-files'

/** A document of « Ranger ». */
export interface Filed {
  key: string
  file: PickedFile
  /** Null until Capi has looked at it. */
  document: FilingDocument | null
  /** An export's first operations. */
  csv?: CsvRows
  /** What a receipt or an invoice prints. */
  receipt?: PrintedReceipt
  /** Where it may go. */
  places: readonly FilingPlace[]
  choice: FilingChoice
  /** Capi could not be asked; asks again. */
  failed: boolean
  retry: () => void
}

/** What Capi cannot do anything with, once the vault is switched off. */
const NO_PLACE: FilingDocument = {
  kind: 'blocked',
  reason: 'Capi ne sait pas le lire',
}

/**
 * Every document waiting, what it is, and what was said of it so far: the
 * page only draws. An account archived meanwhile is asked again.
 */
export function useFiling(): {
  documents: Filed[]
  accounts: AccountDto[]
  payslips: boolean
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
  const imports = sent.data ?? []
  const asked = !held.isPending && !sent.isPending
  const seen = useQueries({
    queries: files.map((file) => seenQuery(file, modules.payslips)),
  })
  const month = shiftMonth(currentMonth(), -1)
  const accountId = accounts.length === 1 ? (accounts[0]?.id ?? null) : null
  const known = (id: string | null) =>
    accounts.some((account) => account.id === id) ? id : null

  const documents = files.map((file, at): Filed => {
    const key = keyOf(file)
    const { data, isError, refetch } = seen[at]
    const found = data && asked ? documentOf(data, { accounts, imports }) : null
    const places = found ? filingPlaces(found, modules) : []
    const document = found && places.length === 0 ? asBlocked(found) : found
    const first = firstFiling(document ?? NO_PLACE, { accountId, month })
    const choice = choices[key] ?? first
    return {
      key,
      file,
      document,
      csv: data?.csv,
      receipt: data?.receipt,
      places,
      choice: { ...choice, accountIds: choice.accountIds.map(known) },
      failed: isError,
      retry: () => void refetch(),
    }
  })
  return { documents, accounts, payslips: modules.payslips }
}

const asBlocked = (document: FilingDocument) =>
  document.kind === 'blocked' ? document : NO_PLACE
