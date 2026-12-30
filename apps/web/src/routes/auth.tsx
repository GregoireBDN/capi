import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import { AuthCard } from '#/components/auth'
import {
  getDemoSignInAvailable,
  getOidcProviders,
  getRegistrationOpen,
} from '#/lib/auth'
import { redirectIfAuthenticated } from '#/lib/auth-guard'
import { eraseLeftovers } from '#/lib/offline-leftovers'
import { safeReturnPath } from '#/lib/post-login'

interface AuthSearch {
  mode?: 'register'
  /** The OAuth consent page to come back to after signing in (#78). */
  redirect?: string
  /** Back from Google, signed in there: open the data (#896). */
  etape?: 'google'
  /** Back from Google with nothing to open. */
  google?: 'inconnu' | 'erreur'
}

// Its own constant: inside the route's options the page's types are lost.
const validateSearch = checkedSearch(
  (search: Record<string, unknown>): AuthSearch => {
    const redirect = safeReturnPath(search['redirect']) ?? undefined
    if (search['mode'] === 'register') return { mode: 'register' }
    const google =
      search['google'] === 'inconnu' || search['google'] === 'erreur'
        ? search['google']
        : undefined
    return {
      ...(redirect ? { redirect } : {}),
      ...(search['etape'] === 'google' ? { etape: 'google' as const } : {}),
      ...(google ? { google } : {}),
    }
  },
)

export const Route = createFileRoute('/auth')({
  validateSearch,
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
  const { mode, etape, google } = Route.useSearch()
  const initialMode = etape === 'google' ? 'google-step' : (mode ?? 'login')
  // The figures an older Capi kept go even if nobody signs in again (#1624).
  useEffect(() => void eraseLeftovers().catch(() => undefined), [])

  return (
    <AuthCard
      // Remount when the requested mode changes so the card picks it up.
      key={initialMode}
      registrationOpen={registrationOpen}
      demoSignIn={demoSignIn}
      initialMode={initialMode}
      providers={providers}
      googleError={google}
    />
  )
}
