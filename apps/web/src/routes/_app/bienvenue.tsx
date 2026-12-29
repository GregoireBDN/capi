import { createFileRoute } from '@tanstack/react-router'
import { WelcomeFlow } from '#/components/welcome'
import { useAuth } from '#/lib/auth-context'

export const Route = createFileRoute('/_app/bienvenue')({
  head: () => ({ meta: [{ title: 'Bienvenue · Capi' }] }),
  component: WelcomePage,
})

/**
 * The first screen after an invitation sign-up (#546): the welcome in four
 * steps (#1536), `components/welcome/`.
 */
function WelcomePage() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const shown = user ?? guardUser
  return <WelcomeFlow name={shown.name} email={shown.email} />
}
