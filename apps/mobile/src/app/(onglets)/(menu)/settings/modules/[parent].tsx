import { MODULE_GLYPHS, moduleChildren } from '@capi/shared/module-settings'
import { isModuleId, MODULES } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { useMemo } from 'react'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ModuleParts } from '#/settings/ModulesList'
import { glyphIcon } from '#/ui/Glyph'

function Parts({ parent, marked }: { parent: ModuleId; marked?: ModuleId }) {
  // One component a module: a new one at each render would draw it again.
  const icon = useMemo(() => glyphIcon(MODULE_GLYPHS[parent]), [parent])
  return (
    <Screen>
      <PageHeader
        title={MODULES[parent].label}
        icon={icon}
        back={{ label: 'Modules', href: '/settings/modules' }}
      />
      <ModuleParts parent={parent} marked={marked} />
    </Screen>
  )
}

/** Réglages › Modules › what is in one (#1646): Placements, à plusieurs. */
export default function ModulePartsPage() {
  const { parent, module } = useLocalSearchParams<{
    parent: string
    module?: string
  }>()
  if (!isModuleId(parent) || moduleChildren(parent).length === 0)
    return <Redirect href="/settings/modules" />
  return (
    <Parts
      parent={parent}
      marked={module && isModuleId(module) ? module : undefined}
    />
  )
}
