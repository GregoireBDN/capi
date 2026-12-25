import { isModuleId } from '@capi/shared/modules'
import { useLocalSearchParams } from 'expo-router'
import { Blocks } from 'lucide-react-native'
import { useRef } from 'react'
import type { ComponentRef } from 'react'
import type { ScrollView } from 'react-native'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ModulesList } from '#/settings/ModulesList'

/** Room left above the module a switched-off page led to. */
const ABOVE = 110

/** Réglages › Modules (#981): what each user switches on and off. */
export default function ModulesPage() {
  const { module } = useLocalSearchParams<{ module?: string }>()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  return (
    <Screen scroll={scroll}>
      <PageHeader
        title="Modules"
        icon={Blocks}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      <ModulesList
        ringed={module && isModuleId(module) ? module : undefined}
        onFound={(y) => scroll.current?.scrollTo({ y: Math.max(y - ABOVE, 0) })}
      />
    </Screen>
  )
}
