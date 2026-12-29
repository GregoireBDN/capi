import { createFileRoute } from '@tanstack/react-router'
import { redirectIfAuthenticated } from '#/lib/auth-guard'
import { AdminSignIn } from '../shell/AdminSignIn'

/** Capi's own sign-in on the admin's address: password or passkey only. */
export const Route = createFileRoute('/auth')({
  beforeLoad: () => redirectIfAuthenticated(),
  head: () => ({ meta: [{ title: 'Connexion · Capi Admin' }] }),
  component: AdminSignIn,
})
