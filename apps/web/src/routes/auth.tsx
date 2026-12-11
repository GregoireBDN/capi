import { createFileRoute } from '@tanstack/react-router'
import type { OidcProvider } from '#/api/types.gen'
import type { OidcError } from '#/components/auth/LoginForm'
import { isOidcProvider } from '#/components/auth/oidc-brands'
import { AuthCard } from '#/components/auth/AuthCard'
import {
  getDemoSignInAvailable,
  getOidcProviders,
  getRegistrationOpen,
} from '#/lib/auth'
import { redirectIfAuthenticated } from '#/lib/auth-guard'
import { safeReturnPath } from '#/lib/post-login'

interface AuthSearch {
  mode?: 'register'
  /** The OAuth consent page to come back to after signing in (#78). */
  redirect?: string
  /** Back from Google or Apple, signed in there: open the data (#896, #897). */
  etape?: OidcProvider
  /** Back from one with nothing to open (`?google=inconnu`, `?apple=erreur`). */
  google?: OidcError['kind']
  apple?: OidcError['kind']
  microsoft?: OidcError['kind']
}

const OUTSIDE = ['google', 'apple', 'microsoft'] as const

function errorKind(value: unknown): OidcError['kind'] | undefined {
  return value === 'inconnu' || value === 'erreur' ? value : undefined
}

export const Route = createFileRoute('/auth')({
  validateSearch: (search: Record<string, unknown>): AuthSearch => {
    const redirect = safeReturnPath(search['redirect']) ?? undefined
    if (search['mode'] === 'register') return { mode: 'register' }
    const etape = search['etape']
    const errors: Partial<Record<OidcProvider, OidcError['kind']>> = {}
    for (const provider of OUTSIDE) {
      const kind = errorKind(search[provider])
      if (kind) errors[provider] = kind
    }
    return {
      ...(redirect ? { redirect } : {}),
      ...(isOidcProvider(etape) ? { etape } : {}),
      ...errors,
    }
  },
  beforeLoad: ({ search }) => redirectIfAuthenticated(search.redirect),
  loader: async () => {
    const [registrationOpen, demoSignIn, providers] = await Promise.all([
      getRegistrationOpen(),
      getDemoSignInAvailable(),
      getOidcProviders(),
    ])
    return { registrationOpen, demoSignIn, providers }
  },
  head: () => ({ meta: [{ title: 'Connexion · Capi' }] }),
  component: AuthPage,
})

function AuthPage() {
  const { registrationOpen, demoSignIn, providers } = Route.useLoaderData()
  const search = Route.useSearch()
  const initialMode = search.etape ? 'oidc-step' : (search.mode ?? 'login')
  const failed = OUTSIDE.find((provider) => search[provider])
  const oidcError = failed
    ? { provider: failed, kind: search[failed]! }
    : undefined

  return (
    <AuthCard
      // Remount when the requested mode changes so the card picks it up.
      key={initialMode}
      registrationOpen={registrationOpen}
      demoSignIn={demoSignIn}
      initialMode={initialMode}
      providers={providers}
      oidcError={oidcError}
    />
  )
}
