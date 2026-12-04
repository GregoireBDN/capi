import { createFileRoute } from '@tanstack/react-router'
import { InvitationSignUp } from '#/components/auth/InvitationSignUp'
import { redirectIfAuthenticated } from '#/lib/auth-guard'

/**
 * The invited friend's sign-up page (#546). The code is in the link's
 * fragment (`/inscription#code=…`), read in the browser only.
 */
export const Route = createFileRoute('/inscription')({
  beforeLoad: () => redirectIfAuthenticated(),
  head: () => ({ meta: [{ title: 'Inscription · Capi' }] }),
  component: InvitationSignUp,
})
