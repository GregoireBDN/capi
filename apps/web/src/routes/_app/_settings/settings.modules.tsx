import { createFileRoute, redirect } from '@tanstack/react-router'
import { modulePage } from '@capi/shared/module-settings'
import { isModuleId } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { PageHeader } from '#/components/app-shell'
import { ModulesSettings } from '#/components/modules-settings'
import { ROUTES } from '#/lib/routes'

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
  // A module inside another, or with others in it, has its switch there.
  beforeLoad: ({ search: { module } }) => {
    const parent = module && modulePage(module)
    if (parent)
      throw redirect({
        to: ROUTES.settingsModulesOf,
        params: { parent },
        search: { module },
      })
  },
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
