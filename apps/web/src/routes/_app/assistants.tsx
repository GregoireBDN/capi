import { createFileRoute } from '@tanstack/react-router'
import { AssistantsPage } from '#/components/access'
import { SparklesIcon } from 'lucide-react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { useAuth } from '#/lib/auth-context'

export const Route = createFileRoute('/_app/assistants')({
  head: () => ({ meta: [{ title: 'Assistants · Capi' }] }),
  component: AssistantsRoute,
})

/**
 * Assistants (#1054): Claude, ChatGPT and Gemini, what they can reach and
 * every access, a page of the « Assistant IA » module (#1053). Its header
 * is Menu's icon on a blue tile, the way back on it, like every Menu page.
 */
function AssistantsRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const { email } = user ?? guardUser

  return (
    <div className="@container space-y-4">
      <PageHeader
        title="Assistants"
        leading={<PageTile icon={<SparklesIcon />} />}
      />
      <AssistantsPage email={email} />
    </div>
  )
}
