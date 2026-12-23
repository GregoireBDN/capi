import { createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import { AuthCard } from '#/components/auth'
import {
  getDemoSignInAvailable,
  getOidcProviders,
  getRegistrationOpen,
} from '#/lib/auth'
import { redirectIfAuthenticated } from '#/lib/auth-guard'
import { forgetAddLists } from '#/lib/offline/lists'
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

export const Route = createFileRoute('/auth')({
  validateSearch: (search: Record<string, unknown>): AuthSearch => {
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
  // Nobody is signed in: no names stay on this phone (#1294).
  useEffect(() => void forgetAddLists().catch(() => undefined), [])
  const initialMode = etape === 'google' ? 'google-step' : (mode ?? 'login')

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
