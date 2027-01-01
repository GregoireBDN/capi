import { redirect } from '@tanstack/react-router'
import { createIsomorphicFn, createServerFn } from '@tanstack/react-start'
import { isModuleClosed } from '@capi/shared/module-settings'
import { moduleOfPath } from '@capi/shared/modules'
import { createClient } from '#/api/client'
import { modulesControllerList } from '#/api'
import type { ModuleStateDto } from '#/api/types.gen'
import {
  CURRENT_USER_CACHE_MS,
  notifyGuardStale,
  onCurrentUserForgotten,
} from '#/lib/current-user'
import { isOffline } from '#/lib/network-error'
import { ROUTES } from '#/lib/routes'
import {
  serverApiUrl,
  serverClientIp,
  serverEdge,
  withServerCookies,
} from '#/lib/server-api'
import { forwardedFor } from '#/lib/forwarded'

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

type Modules = ModuleStateDto[] | null

let known: { modules: ModuleStateDto[]; until: number } | undefined
let inFlight: Promise<Modules> | undefined

/** Drops the remembered modules: they were switched, or the user left. */
export function forgetModules(): void {
  known = undefined
  inFlight = undefined
}
onCurrentUserForgotten(forgetModules)

/** The modules the server rendered the page with (`rememberCurrentUser`). */
export function rememberModules(modules: Modules, now = Date.now): void {
  if (modules) known ??= { modules, until: now() + CURRENT_USER_CACHE_MS }
}

/**
 * The modules in the browser, like the user (`loadCurrentUser`): the known
 * ones at once, so a change of page never waits, asked again behind the
 * page once they are older than `CURRENT_USER_CACHE_MS`; a change runs the
 * guards again.
 */
export async function loadModules(
  list: () => Promise<Modules>,
  now: () => number = Date.now,
): Promise<Modules> {
  if (!known) return askOnce(list, now)
  if (known.until <= now() && !isOffline()) {
    const before = JSON.stringify(known.modules)
    askOnce(list, now).then(
      (modules) => {
        if (modules && JSON.stringify(modules) !== before) notifyGuardStale()
      },
      () => undefined,
    )
  }
  return known.modules
}

function askOnce(
  list: () => Promise<Modules>,
  now: () => number,
): Promise<Modules> {
  const request = (inFlight ??= list().then(
    (modules) => {
      if (inFlight === request) {
        inFlight = undefined
        if (modules) known = { modules, until: now() + CURRENT_USER_CACHE_MS }
      }
      return modules
    },
    (error: unknown) => {
      if (inFlight === request) inFlight = undefined
      throw error
    },
  ))
  return request
}

/** The signed-in user's modules, or null when the API can't say. */
export const fetchModules = createIsomorphicFn()
  .server(() => getModules())
  .client(() =>
    loadModules(
      async () =>
        (await modulesControllerList({ throwOnError: false })).data?.modules ??
        null,
    ),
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
    // Closed to this account: it has no switch to lead to.
    if (isModuleClosed(modules, module))
      throw redirect({ to: ROUTES.dashboard })
    throw redirect({ to: ROUTES.settingsModules, search: { module } })
  }
}
