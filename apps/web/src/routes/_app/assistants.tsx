import { createFileRoute } from '@tanstack/react-router'
import { AssistantsPage } from '#/components/access'
import { PageHeader } from '#/components/app-shell'
import { useAuth } from '#/lib/auth-context'

export const Route = createFileRoute('/_app/assistants')({
  head: () => ({ meta: [{ title: 'Assistants · Capi' }] }),
  component: AssistantsRoute,
})

/**
 * Assistants (#1054): Claude, ChatGPT and Gemini, what they can reach and
 * every access, a page of the « Assistant IA » module (#1053).
 */
function AssistantsRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const { email } = user ?? guardUser

  return (
    <div className="@container space-y-6">
      <PageHeader title="Assistants" />
      <AssistantsPage email={email} />
    </div>
  )
}
