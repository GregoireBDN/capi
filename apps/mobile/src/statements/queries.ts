import type { ApiRefusal } from '@capi/shared/import-errors'
import type { CommitImportDto } from '@capi/shared/import-preview'
import { queryOptions } from '@tanstack/react-query'
import {
  importsControllerCommit,
  importsControllerFindOne,
  importsControllerIdentify,
  importsControllerPreview,
  importsControllerRemove,
} from '#/api'
import type { AccountDto } from '#/api/types.gen'
import { dataOf, queryClient } from '#/lib/queries'
import { refusalOf } from '#/lib/refusal'
import type { PickedFile } from './pick'

export { importsQuery } from '#/accounts/queries'

/** One import: its preview while it waits, what undoing it would lose after. */
export const importQuery = (id: string) =>
  queryOptions({
    queryKey: ['imports', id],
    queryFn: () => dataOf(importsControllerFindOne<true>({ path: { id } })),
    staleTime: 0,
  })

/**
 * A bank account fed by bank exports: not one followed by its balance alone
 * (« Solde seul », #775), nor an archived one. Only these take an import.
 */
export const takesImports = (account: AccountDto): boolean =>
  (account.type === 'checking' || account.type === 'savings') &&
  !account.balanceOnly &&
  account.archivedAt === null

/** The phone hands a file over by its address; the browser by itself. */
const part = (file: PickedFile) =>
  (file.file ?? { uri: file.uri, name: file.name, type: file.type }) as Blob

const asForm = (body: unknown) => {
  const form = new FormData()
  const parts = Object.entries(body as Record<string, string | Blob>)
  for (const [name, value] of parts) form.append(name, value)
  return form
}

/** What a PDF is: a statement and its accounts, a payslip, or unknown. */
export const identifyFile = (file: PickedFile) =>
  dataOf(
    importsControllerIdentify<true>({
      body: { file: part(file) },
      bodySerializer: asForm,
    }),
  )

/** The file read for an account: nothing is written before « Valider ». */
export const previewFile = (
  file: PickedFile,
  accountId: string,
  statement?: number,
) =>
  dataOf(
    importsControllerPreview<true>({
      body: {
        file: part(file),
        accountId,
        ...(statement !== undefined && { statement }),
      },
      bodySerializer: asForm,
    }),
  )

/** Everything an import moves, read again. */
const MOVED = [
  'imports',
  'accounts',
  'transactions',
  'coverage',
  'dashboard',
  'budgets',
  'envelopes',
  'recurring',
  'todos',
  'review-count',
  'owed',
]
export const afterImport = () =>
  Promise.all(
    MOVED.map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
  )

/** « Valider »: the new rows are written, with the choices made. */
export async function commitImport(id: string, body: CommitImportDto) {
  const committed = await dataOf(
    importsControllerCommit<true>({ path: { id }, body }),
  )
  await afterImport()
  return committed
}

/** A preview dropped, or a committed import undone with its operations. */
export async function removeImport(id: string) {
  const result = await dataOf(importsControllerRemove<true>({ path: { id } }))
  await afterImport()
  return result
}

/** An API refusal as the shared words read it: no answer has no status. */
export function refusal(error: unknown): ApiRefusal | null {
  const read = refusalOf(error)
  return read && { ...read, status: read.status === 0 ? null : read.status }
}
