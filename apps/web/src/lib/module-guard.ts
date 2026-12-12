import { redirect } from '@tanstack/react-router'
import { createIsomorphicFn, createServerFn } from '@tanstack/react-start'
import { moduleOfPath } from '@capi/shared/modules'
import { createClient } from '#/api/client'
import { modulesControllerList } from '#/api'
import type { ModuleStateDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'
import {
  serverApiUrl,
  serverClientIp,
  serverEdge,
  withServerCookies,
} from '#/lib/server-api'
import { forwardedFor } from '#/lib/server-session'

/** The signed-in user's modules during SSR, or null when the API can't say. */
const getModules = createServerFn().handler(
  async (): Promise<ModuleStateDto[] | null> => {
    const res = await modulesControllerList({
      client: createClient({
        baseUrl: serverApiUrl(),
        headers: {
          ...forwardedFor({ clientIp: serverClientIp(), edge: serverEdge() }),
          ...withServerCookies().headers,
        },
      }),
      throwOnError: false,
    })
    return res.data?.modules ?? null
  },
)

/** The signed-in user's modules, or null when the API can't say. */
export const fetchModules = createIsomorphicFn()
  .server(() => getModules())
  .client(
    async (): Promise<ModuleStateDto[] | null> =>
      (await modulesControllerList({ throwOnError: false })).data?.modules ??
      null,
  )

/**
 * Whether `pathname` may open with `modules`: a page of a module the user
 * switched off may not (ADR 0013 § 5). Unknown states let the page answer.
 */
export function isPageAllowed(
  pathname: string,
  modules: readonly ModuleStateDto[] | null,
): boolean {
  const module = moduleOfPath(pathname)
  if (!module || !modules) return true
  return modules.find((state) => state.id === module)?.enabled ?? true
}

/**
 * Route guard of the authenticated layout (#980): a page of a module the
 * user switched off sends them to Réglages › Modules, on its card (#981).
 */
export function requireModuleOf(
  pathname: string,
  modules: readonly ModuleStateDto[] | null,
): void {
  const module = moduleOfPath(pathname)
  if (module && !isPageAllowed(pathname, modules)) {
    throw redirect({ to: ROUTES.settingsModules, search: { module } })
  }
}
