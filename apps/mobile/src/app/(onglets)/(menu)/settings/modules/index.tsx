import { moduleParent } from '@capi/shared/module-settings'
import { isModuleId } from '@capi/shared/modules'
import { Redirect, useLocalSearchParams } from 'expo-router'
import type { Href } from 'expo-router'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ModulesList } from '#/settings/ModulesList'
import { SETTING_ICONS } from '#/settings/setting-pages'

/** Réglages › Modules (#981): what each user switches on and off. */
export default function ModulesPage() {
  const { module } = useLocalSearchParams<{ module?: string }>()
  const marked = module && isModuleId(module) ? module : undefined
  // A module inside another has its switch on that one's page.
  const parent = marked && moduleParent(marked)
  if (parent)
    return (
      <Redirect href={`/settings/modules/${parent}?module=${marked}`} />
    )
  return (
    <Screen>
      <PageHeader
        title="Modules"
        icon={SETTING_ICONS.modules}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      <ModulesList marked={marked} />
    </Screen>
  )
}
