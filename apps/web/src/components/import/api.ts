import { queryOptions } from '@tanstack/react-query'
import { importProfilesControllerList, importsControllerList } from '#/api'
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

/** Saved CSV formats (#431). */
export const importProfilesQuery = queryOptions({
  queryKey: importKeys.profiles,
  queryFn: () => unwrap(importProfilesControllerList({ throwOnError: false })),
})

/** Largest file the API accepts (mirrors `IMPORT_FILE_MAX_BYTES`). */
export { IMPORT_MAX_BYTES as MAX_FILE_BYTES } from '@capi/shared/import-queue'
