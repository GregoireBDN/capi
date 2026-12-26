import { QueryClient } from '@tanstack/react-query'
import { SECOND_MS } from '@capi/shared/durations'
import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import './lib/api-client'
import { APP_SCROLL_ID } from '#/components/app-shell'
import { PagePending } from './components/PagePending'
import { RouteError } from './components/RouteError'
import { getCspNonce } from './lib/csp-nonce'
import { onGuardStale } from './lib/current-user'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  // One client per router: on the server, a router (and so a cache) per request.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30 * SECOND_MS, retry: 1 },
      mutations: { retry: false },
    },
  })

  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    // The signed-in pages scroll in their own area, not the window (#418):
    // a new page starts at its top, back / forward restore it.
    scrollToTopSelectors: [`#${APP_SCROLL_ID}`],
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    // French error page with "Réessayer" instead of the router's default
    // (English, no retry), e.g. for in-app navigations while offline.
    defaultErrorComponent: RouteError,
    // Page skeleton instead of the previous page when a navigation takes
    // longer than a second: only the first page after signing in, later
    // ones never wait for the guard (`loadCurrentUser`).
    defaultPendingComponent: PagePending,
    defaultPendingMs: 1000,
    // Nonce of the response's Content-Security-Policy, for TanStack's inline
    // scripts (`src/start.ts`); the client reads it back from the page.
    ssr: { nonce: getCspNonce() },
  })

  // What a guard answered from memory changed behind the page (signed out,
  // other modules): the guards run again and redirect if they must.
  if (typeof window !== 'undefined') {
    onGuardStale(() => void router.invalidate())
  }

  // Wraps the app in a QueryClientProvider and streams SSR-fetched queries.
  setupRouterSsrQueryIntegration({ router, queryClient })

  return router
}

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /**
     * A month page: its month (`MonthNavigator`) is in the app header, a
     * bar of its own on phones whose room is kept from the first render
     * (#401).
     */
    monthBar?: boolean
  }
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
