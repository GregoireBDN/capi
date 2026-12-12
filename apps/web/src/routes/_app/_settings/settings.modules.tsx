import { createFileRoute } from '@tanstack/react-router'
import { isModuleId } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { PageHeader } from '#/components/app-shell'
import { ModulesSettings } from '#/components/modules-settings'

interface ModulesSearch {
  /** The module whose switched-off page sent the user here. */
  module?: ModuleId
}

export const Route = createFileRoute('/_app/_settings/settings/modules')({
  head: () => ({ meta: [{ title: 'Modules · Capi' }] }),
  validateSearch: (search: Record<string, unknown>): ModulesSearch =>
    typeof search.module === 'string' && isModuleId(search.module)
      ? { module: search.module }
      : {},
  component: ModulesRoute,
})

/** Réglages › Modules (#981): what each user switches on and off. */
function ModulesRoute() {
  const { module } = Route.useSearch()
  return (
    <div className="@container space-y-6">
      <PageHeader title="Modules" />
      <ModulesSettings highlight={module} />
    </div>
  )
}
