import type { formatBody } from '@capi/shared/import-format'
import type { LineFixBody } from '@capi/shared/import-lines'
import type { CommitImportDto } from '@capi/shared/import-preview'
import { queryOptions } from '@tanstack/react-query'
import {
  coverageControllerStatements,
  importProfilesControllerCreate,
  importProfilesControllerInspect,
  importProfilesControllerList,
  importProfilesControllerRemove,
  importProfilesControllerUpdate,
  importsControllerCommit,
  importsControllerFindOne,
  importsControllerFixLine,
  importsControllerIdentify,
  importsControllerPreview,
  importsControllerRemove,
  importsControllerUnfixLine,
} from '#/api'
import type { AccountDto, ImportDetailDto } from '#/api/types.gen'
import { dataOf, queryClient } from '#/lib/queries'
import { filePart } from '#/lib/pick-files'
import type { PickedFile } from '#/lib/pick-files'

export { importsQuery } from '#/accounts/queries'
export { refusal } from '#/lib/refusal'

/**
 * The last twelve months and the day of the last operation (#1650). Under
 * `coverage`: whatever moves the operations reads it again.
 */
export const statementYearQuery = queryOptions({
  queryKey: ['coverage', 'statements'],
  queryFn: () => dataOf(coverageControllerStatements<true>()),
  staleTime: 0,
})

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
      body: { file: filePart(file) },
      bodySerializer: asForm,
    }),
  )

/**
 * The file read for an account: nothing is written before « Valider ».
 * `profileId` reads it with a saved format, just given or changed (#431).
 */
export const previewFile = (
  file: PickedFile,
  accountId: string,
  /** `statement`: which account of a PDF of several. */
  how: { statement?: number; profileId?: string } = {},
) =>
  dataOf(
    importsControllerPreview<true>({
      body: {
        file: filePart(file),
        accountId,
        ...(how.statement !== undefined && { statement: how.statement }),
        ...(how.profileId !== undefined && { profileId: how.profileId }),
      },
      bodySerializer: asForm,
    }),
  )

/** The formats saved from files no reader knew (#431). */
export const formatsQuery = queryOptions({
  queryKey: ['import-profiles'],
  queryFn: () => dataOf(importProfilesControllerList<true>()),
})

/** A CSV as the API sees it: its columns, its first lines, its guesses. */
export const inspectFile = (file: PickedFile) =>
  dataOf(
    importProfilesControllerInspect<true>({
      body: { file: filePart(file) },
      bodySerializer: asForm,
    }),
  )

/** A format saved, over the one being changed when there is one. */
export async function saveFormat(
  body: ReturnType<typeof formatBody>,
  id?: string,
) {
  const saved = await dataOf(
    id
      ? importProfilesControllerUpdate<true>({ path: { id }, body })
      : importProfilesControllerCreate<true>({ body }),
  )
  void queryClient.invalidateQueries({ queryKey: formatsQuery.queryKey })
  return saved
}

/** A saved format forgotten: its next file is asked its columns again. */
export async function removeFormat(id: string) {
  await importProfilesControllerRemove<true>({ path: { id } })
  await queryClient.invalidateQueries({ queryKey: formatsQuery.queryKey })
}

/** The preview as the API checked it again, shown at once on its page. */
function previewChanged(detail: ImportDetailDto) {
  queryClient.setQueryData(importQuery(detail.id).queryKey, detail)
  void queryClient.invalidateQueries({ queryKey: ['imports'], exact: true })
  return detail
}

/**
 * A line of the file typed by hand (#433): the API checks it with the
 * whole file again (dedupe, balances, rules). Nothing is written.
 */
export const fixLine = (id: string, lineNumber: number, body: LineFixBody) =>
  dataOf(
    importsControllerFixLine<true>({ path: { id, lineNumber }, body }),
  ).then(previewChanged)

/** A typed line left out again: back among the unreadable ones. */
export const unfixLine = (id: string, lineNumber: number) =>
  dataOf(importsControllerUnfixLine<true>({ path: { id, lineNumber } })).then(
    previewChanged,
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
