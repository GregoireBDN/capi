import { queryOptions } from '@tanstack/react-query'
import {
  dataExportControllerSummary,
  modulesControllerSwitch,
  profileControllerRemove,
  profileControllerUpdate,
  transparencyControllerDatabaseAccesses,
} from '#/api'
import type { ModuleId } from '@capi/shared/modules'
import type { UserDto } from '#/api/types.gen'
import { dataOf, modulesQuery, queryClient, refreshAll } from '#/lib/queries'

/** The account's name, saved then shown everywhere at once. */
export async function saveName(name: string) {
  const user = await dataOf(profileControllerUpdate<true>({ body: { name } }))
  queryClient.setQueryData<UserDto | null>(
    ['me'],
    (me) => me && { ...me, name: user.name },
  )
}

/** Everything the user owns, gone; the API wants a sign-in under 5 minutes. */
export const deleteAccount = () => profileControllerRemove<true>()

/** One switch of Réglages › Modules: the menu, the home and the tiles follow. */
export async function switchModuleTo(id: ModuleId, enabled: boolean) {
  const saved = await dataOf(
    modulesControllerSwitch<true>({ body: { id, enabled } }),
  )
  queryClient.setQueryData(modulesQuery.queryKey, saved)
  void refreshAll()
  return saved
}

/** What the archive of « Mes données » will hold (#548). */
export const exportSummaryQuery = queryOptions({
  queryKey: ['data-export', 'summary'],
  queryFn: () => dataOf(dataExportControllerSummary<true>()),
})

/** Each time the server's database was opened outside the app (#743). */
export const databaseAccessesQuery = queryOptions({
  queryKey: ['transparency', 'database-accesses'],
  queryFn: () => dataOf(transparencyControllerDatabaseAccesses<true>()),
  staleTime: 0,
})
