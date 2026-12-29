import { QueryClient } from '@tanstack/react-query'
import { SECOND_MS } from '@capi/shared/durations'
import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import '#/lib/api-client'
import { APP_SCROLL_ID } from '#/components/app-shell'
import { PagePending } from '#/components/PagePending'
import { RouteError } from '#/components/RouteError'
import { getCspNonce } from '#/lib/csp-nonce'
import { onGuardStale } from '#/lib/current-user'
import { routeTree } from './routeTree.gen'

/** The admin's own router (#1682), set as Capi's (`src/router.tsx`). */
export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30 * SECOND_MS, retry: 1 },
      mutations: { retry: false },
    },
  })
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    scrollToTopSelectors: [`#${APP_SCROLL_ID}`],
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: RouteError,
    defaultPendingComponent: PagePending,
    defaultPendingMs: SECOND_MS,
    ssr: { nonce: getCspNonce() },
  })
  if (typeof window !== 'undefined')
    onGuardStale(() => void router.invalidate())
  setupRouterSsrQueryIntegration({ router, queryClient })
  return router
}
