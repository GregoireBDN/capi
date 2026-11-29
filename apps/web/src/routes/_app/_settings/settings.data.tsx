import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { DataExportPanel } from '#/components/data-export/DataExportPanel'
import { useAuth } from '#/lib/auth-context'

export const Route = createFileRoute('/_app/_settings/settings/data')({
  head: () => ({ meta: [{ title: 'Mes données · Capi' }] }),
  component: DataRoute,
})

/** Réglages › Mes données (#548): download everything as a zip. */
function DataRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  return (
    <div className="@container space-y-6">
      <PageHeader title="Mes données" />
      <DataExportPanel email={(user ?? guardUser).email} />
    </div>
  )
}
