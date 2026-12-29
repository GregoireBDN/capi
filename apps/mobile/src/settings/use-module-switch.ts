import { statesOfModules } from '@capi/shared/module-settings'
import { dependentsOf, switchModule } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { haptic } from '#/lib/haptics'
import { modulesQuery } from '#/lib/queries'
import { toastFailed } from '#/ui/Toast'
import { switchModuleTo } from './queries'

/**
 * The modules' states and their switch, saved at once: a switch hides or
 * shows, never deletes or recomputes (ADR 0013 § 1). Switching a module off
 * asks first, in the `/eteindre` panel, when it takes others with it.
 */
export function useModuleSwitch() {
  const modules = useQuery(modulesQuery)
  const loaded = modules.data?.modules
  const [states, setStates] = useState(() => loaded && statesOfModules(loaded))
  // The `/eteindre` panel and another device switch them too.
  useEffect(() => {
    if (loaded) setStates(statesOfModules(loaded))
  }, [loaded])

  const onSwitch = (id: ModuleId, enabled: boolean) => {
    if (!states) return
    if (!enabled && dependentsOf(id).some((other) => states[other])) {
      haptic.open()
      return router.push({ pathname: '/eteindre', params: { module: id } })
    }
    const before = states
    setStates(switchModule(states, id, enabled))
    switchModuleTo(id, enabled).catch(() => {
      haptic.refused()
      toastFailed('Module pas changé, réessaie')
      setStates(before)
    })
  }
  return { modules, states, onSwitch }
}
