import { createIsomorphicFn } from '@tanstack/react-start'
import { createContext, useContext } from 'react'

/**
 * Which server this is (#454, #581), so the owner always knows where he is:
 * his Mac, staging or the real data. Staging (#421) runs the same images as
 * production, so the difference is a runtime variable of the web service,
 * `APP_ENVIRONMENT` (`docker-compose.staging.yml`), read on the server only.
 *
 * - `APP_ENVIRONMENT` wins when it names one of the three.
 * - Unset or unknown: `local` outside a production build (`pnpm dev`, the
 *   demo servers of the worktrees, with no variable), else `production`. The
 *   production image runs `NODE_ENV=production`, so it never falls back to
 *   `local` and still needs no variable.
 */
export type AppEnvironment = 'local' | 'staging' | 'production'

const APP_ENVIRONMENTS: readonly AppEnvironment[] = [
  'local',
  'staging',
  'production',
]

export function parseAppEnvironment(
  value: string | null | undefined,
  nodeEnv: string | undefined = 'production',
): AppEnvironment {
  const named = value?.trim().toLowerCase()
  if (APP_ENVIRONMENTS.includes(named as AppEnvironment)) {
    return named as AppEnvironment
  }
  return nodeEnv === 'production' ? 'production' : 'local'
}

/**
 * Attribute of `<html>` carrying the environment the server rendered
 * (`routes/__root.tsx`), which the client reads back: no request, so it also
 * holds offline and after `router.invalidate()`.
 */
export const ENVIRONMENT_ATTRIBUTE = 'data-environment'

export const readAppEnvironment = createIsomorphicFn()
  .server(() =>
    parseAppEnvironment(
      process.env['APP_ENVIRONMENT'],
      process.env['NODE_ENV'],
    ),
  )
  .client(() =>
    parseAppEnvironment(
      document.documentElement.getAttribute(ENVIRONMENT_ATTRIBUTE),
    ),
  )

const AppEnvironmentContext = createContext<AppEnvironment>('production')

/** Set once in `routes/__root.tsx`; production when absent (tests). */
export const AppEnvironmentProvider = AppEnvironmentContext.Provider

export function useAppEnvironment(): AppEnvironment {
  return useContext(AppEnvironmentContext)
}
