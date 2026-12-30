import { checkedSearch } from '#/lib/checked-search'
import { MODULE_GLYPHS, moduleChildren } from '@capi/shared/module-settings'
import { isModuleId, MODULES } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { PageHeader, PageTile } from '#/components/app-shell'
import { ModuleParts } from '#/components/modules-settings'
import { Glyph } from '#/components/shared'
import { ROUTES } from '#/lib/routes'

interface ModulePartsSearch {
  /** The module whose switched-off page sent the user here. */
  module?: ModuleId
}

// Its own constant: inside the route's options the page's types are lost.
const validateSearch = checkedSearch(
  (search: Record<string, unknown>): ModulePartsSearch =>
    typeof search.module === 'string' && isModuleId(search.module)
      ? { module: search.module }
      : {},
)

export const Route = createFileRoute(
  '/_app/_settings/settings/modules_/$parent',
)({
  validateSearch,
  loader: ({ params: { parent } }) => {
    if (!isModuleId(parent) || moduleChildren(parent).length === 0)
      throw notFound()
    return { parent }
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [{ title: `${MODULES[loaderData.parent].label} · Capi` }]
      : [],
  }),
  component: ModulePartsRoute,
})

/** Réglages › Modules › what is in one (#1646): Placements, à plusieurs. */
function ModulePartsRoute() {
  const { parent } = Route.useLoaderData()
  const { module } = Route.useSearch()
  return (
    <div className="@container space-y-6">
      <PageHeader
        title={MODULES[parent].label}
        back={{ label: 'Modules', to: ROUTES.settingsModules }}
        leading={
          <PageTile icon={<Glyph name={MODULE_GLYPHS[parent]} />} back />
        }
      />
      <ModuleParts parent={parent} highlight={module} />
    </div>
  )
}
