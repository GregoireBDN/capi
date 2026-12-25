import { queryOptions } from '@tanstack/react-query'
import {
  importProfilesControllerList,
  importsControllerFindOne,
  importsControllerList,
} from '#/api'
import { referenceKeys, unwrap } from '#/lib/queries'

export {
  accountsQuery,
  ApiRequestError,
  categoriesQuery,
  isImportedAccount,
  unwrap,
} from '#/lib/queries'

export const importKeys = {
  ...referenceKeys,
  imports: ['imports'] as const,
  profiles: ['import-profiles'] as const,
}

export const importsQuery = queryOptions({
  queryKey: importKeys.imports,
  queryFn: () => unwrap(importsControllerList({ throwOnError: false })),
})

/** One import: its preview while it waits, what it wrote afterwards. */
export const importQuery = (id: string) =>
  queryOptions({
    queryKey: ['import', id] as const,
    queryFn: () =>
      unwrap(importsControllerFindOne({ path: { id }, throwOnError: false })),
    // A preview is changed from its page only: never read again under it.
    staleTime: Infinity,
  })

/** Saved CSV formats (#431). */
export const importProfilesQuery = queryOptions({
  queryKey: importKeys.profiles,
  queryFn: () => unwrap(importProfilesControllerList({ throwOnError: false })),
})

/** Largest file the API accepts (mirrors `IMPORT_FILE_MAX_BYTES`). */
